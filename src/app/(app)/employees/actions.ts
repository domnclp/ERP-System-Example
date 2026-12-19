"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { z } from "zod";
import { normalizeContactNumber, normalizeGovId, RDO_CODE, ZIP_CODE } from "@/lib/gov-ids";
import { peso } from "@/lib/money";
import { getCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { type FormResult, explainDbError, isId, typedValues } from "@/lib/forms";
import { CIVIL_STATUS_LABEL, DEPARTMENT_SWATCHES, SEPARATION_REASON_LABEL, SEX_LABEL, type CivilStatus, type DepartmentColour, type SeparationReason } from "@/lib/labels";
import { SOLO_PARENT_CHOICE, splitCivilStatus } from "@/lib/personal-details";
import { checkRate } from "@/lib/rates";


const EMPLOYEE_FIELDS = [
  "employeeNo", "firstName", "middleName", "lastName", "nameExtension", "departmentId", "jobDesignationId",
  "birthDate", "homeAddress", "zipCode", "contactNumber", "hireDate", "status", "employmentType", "sssNo", "philhealthNo", "pagibigNo", "tin", "rdoCode", "dailyRate", "rateFrom",
  "separationReason", "separatedOn", "sex", "civilStatus", "soloParentIdNo", "soloParentIdExpires",
] as const;

const optionalText = z.string().trim().transform((v) => (v ? v : null));
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const EmployeeInput = z.object({
  firstName: z.string().trim().min(1, "Enter the first name."),
  middleName: optionalText,
  lastName: z.string().trim().min(1, "Enter the last name."),
  // Jr., Sr., III (REC-5): optional, after the last name.
  nameExtension: z.string().trim().max(10, "Keep the name extension to 10 characters, like Jr. or III.").transform((v) => v || null),
  // Department first, then a designation from its list (REC-5).
  departmentId: z.string().trim().refine(isId, "Choose a department."),
  jobDesignationId: z.string().trim().refine(isId, "Choose a job designation."),
  birthDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the birthday."),
  homeAddress: z.string().trim().min(1, "Enter the home address."),
  zipCode: z.string().trim().regex(ZIP_CODE.pattern, ZIP_CODE.error),
  // REC-5: a mobile number typed any way, saved as +63 9XX XXX XXXX.
  contactNumber: z.string().transform(normalizeContactNumber)
    .refine((v): v is string => v !== null, "Enter a mobile number, like 0917 123 4567 or +63 917 123 4567."),
  // Payroll counts days from it (PAY-17, PAY-9), so it's required.
  hireDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the hire date."),
  status: z.enum(["active", "on_leave", "separated"], "Choose a status."),
  employmentType: z.enum(["regular", "contractual", "project_based"], "Choose an employment type."),
  // Government ID numbers are optional (REC-6): parseEmployee checks a typed one.
  // The RDO code is optional too (REC-5), saved with three digits as the 2316 prints it: 46 is 046.
  rdoCode: z.string().trim().refine((v) => !v || RDO_CODE.pattern.test(v), RDO_CODE.error).transform((v) => (v ? v.padStart(3, "0") : null)),
  // Personal information (REC-7): Sex and Civil status can stay unset.
  sex: z.enum(["", ...Object.keys(SEX_LABEL)] as [string, ...string[]], "Choose Female or Male."),
  civilStatus: z.enum(["", SOLO_PARENT_CHOICE, ...Object.keys(CIVIL_STATUS_LABEL)] as [string, ...string[]], "Choose a civil status."),
  // Only sent for a solo parent.
  soloParentIdNo: z.string().trim().max(40, "Keep the ID number under 40 characters.").optional().transform((v) => v || null),
  soloParentIdExpires: z.union([z.literal("").transform(() => null), z.string().regex(DATE, "Choose the expiry date.")]).optional().transform((v) => v ?? null),
});

// Only when adding (REC-6): blank gets the next number from the database.
const EmployeeNo = z.string().trim().toUpperCase()
  .regex(/^(AEP-\d{4}-\d{3,})?$/, "Enter the employee number like AEP-2019-001, or leave it blank.");

// Only for Separated (REC-5); any other status sends neither.
const SeparationInput = z.object({
  separationReason: z.enum(Object.keys(SEPARATION_REASON_LABEL) as [SeparationReason, ...SeparationReason[]], "Choose the reason."),
  separatedOn: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the last day of work."),
});

const RateInput = z.object({
  dailyRate: z
    .string()
    .trim()
    .regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter the daily rate in pesos, like 650 or 650.50.")
    .refine((v) => Number(v) > 0, "The daily rate must be more than ₱0."),
  effectiveDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date the rate starts."),
});

// Database errors this file's actions can hit, in words an admin can act on.
const KNOWN_ERRORS = {
  rates_one_per_date: "There's already a rate starting on that date. Archive it first.",
  // PAY-28's guards on employee_pay_basis.
  employee_pay_basis_one_per_date: "There's already a switch starting on that cutoff. Remove it first.",
  "A switch starts on the first day": "A switch starts on the first day of an open cutoff, or after the last cutoff ends. Pick a cutoff from the list.",
  "Only a regular employee can be on fixed pay": "Only a regular employee can be on fixed pay. Keep them on daily pay.",
  "used on an approved payslip": "This switch was used on an approved payslip, so it stays. Add a new switch from a later cutoff instead.",
  departments_name: "A department with that name already exists.",
  job_designations_name_active: "That department already has this designation.",
  employees_job_designation_in_department: "Pick a job designation from the department's list.",
  employees_separated_on_after_hire: "The last day of work can't be before the hire date. Change one of them.",
  employees_separated_on_when_separated: "Choose Separated with a last day of work, or another status without one.",
  employees_employee_no_key: "Another employee has that number. Enter another, or leave it blank.",
  employees_separation_reason_when_separated: "Choose Separated with a reason, or another status without one.",
};
const explain = (error: { code?: string; message: string }, what: string) => explainDbError(error, what, KNOWN_ERRORS);

// Every problem at once, keyed by field name, so each shows under its own field.
function parseEmployee(formData: FormData) {
  const parsed = EmployeeInput.safeParse(Object.fromEntries(formData));
  const separation = formData.get("status") === "separated" ? SeparationInput.safeParse(Object.fromEntries(formData)) : null;
  const fields: Record<string, string> = {};
  for (const issue of [...(parsed.error?.issues ?? []), ...(separation?.error?.issues ?? [])]) fields[String(issue.path[0])] ??= issue.message;

  const raw = (name: string) => String(formData.get(name) ?? "");
  const ids = {
    sss_no: normalizeGovId("sss", raw("sssNo")),
    philhealth_no: normalizeGovId("philhealth", raw("philhealthNo")),
    pagibig_no: normalizeGovId("pagibig", raw("pagibigNo")),
    tin: normalizeGovId("tin", raw("tin")),
  };
  const idField = { sss_no: "sssNo", philhealth_no: "philhealthNo", pagibig_no: "pagibigNo", tin: "tin" } as const;
  for (const [key, id] of Object.entries(ids)) if ("error" in id) fields[idField[key as keyof typeof ids]] ??= id.error;

  if (!parsed.success || Object.keys(fields).length) return { fields };
  const v = parsed.data;

  const { soloParent, civilStatus } = splitCivilStatus(v.civilStatus);
  return {
    details: {
      sex: (v.sex || null) as "female" | "male" | null,
      civil_status: civilStatus as CivilStatus | null,
      solo_parent: soloParent,
      // Not a solo parent: the ID goes too.
      solo_parent_id_no: soloParent ? v.soloParentIdNo : null,
      solo_parent_id_expires: soloParent ? v.soloParentIdExpires : null,
    },
    row: {
      // No employee_no: it's set only when adding, and never changes (REC-6).
      first_name: v.firstName,
      middle_name: v.middleName,
      last_name: v.lastName,
      name_extension: v.nameExtension,
      department_id: v.departmentId,
      job_designation_id: v.jobDesignationId,
      contact_number: v.contactNumber,
      hire_date: v.hireDate,
      status: v.status,
      employment_type: v.employmentType,
      // Back to Active or On leave clears both.
      separated_on: separation?.data?.separatedOn ?? null,
      separation_reason: separation?.data?.separationReason ?? null,
    },
    // Their own table, read only with Employees View or Payroll View (REC-3).
    identity: {
      birth_date: v.birthDate,
      home_address: v.homeAddress,
      zip_code: v.zipCode,
      rdo_code: v.rdoCode,
      sss_no: "value" in ids.sss_no ? ids.sss_no.value : null,
      philhealth_no: "value" in ids.philhealth_no ? ids.philhealth_no.value : null,
      pagibig_no: "value" in ids.pagibig_no ? ids.pagibig_no.value : null,
      tin: "value" in ids.tin ? ids.tin.value : null,
    },
  };
}

export async function createEmployee(_prev: FormResult, formData: FormData): Promise<FormResult> {
  // A new employee is always Active (REC-5); status changes on the employee page.
  formData.set("status", "active");
  const typed = typedValues(formData, EMPLOYEE_FIELDS);
  const failed = (error: string): FormResult => ({ error, values: typed, at: Date.now() });

  const employee = parseEmployee(formData);

  // Whoever can set rates must give the first one (PAY-2); others add the employee without it.
  const wantsRate = (await getCurrentAdmin()).can("payroll", "edit");
  const rate = wantsRate
    ? RateInput.safeParse({ dailyRate: typed.dailyRate, effectiveDate: typed.rateFrom })
    : null;
  const fields = { ...("fields" in employee ? employee.fields : {}) };
  const employeeNo = EmployeeNo.safeParse(typed.employeeNo ?? "");
  if (!employeeNo.success) fields.employeeNo = employeeNo.error.issues[0].message;
  for (const issue of rate?.error?.issues ?? []) fields[issue.path[0] === "effectiveDate" ? "rateFrom" : "dailyRate"] ??= issue.message;
  if ("fields" in employee || Object.keys(fields).length) return { fields, values: typed, at: Date.now() };

  const supabase = await createClient();
  const refused = rate?.success && (await rateRefusal(supabase, rate.data, { employmentType: employee.row.employment_type }));
  if (refused) return failed(refused);
  const { data, error } = await supabase
    .from("employees")
    .insert({ ...employee.row, ...(employeeNo.data ? { employee_no: employeeNo.data } : {}) })
    .select("id")
    .single();
  if (error) return failed(explain(error, "add employees"));
  const { error: identityError } = await supabase.from("employee_private").insert({ employee_id: data.id, ...employee.identity });
  // The employee exists even if this fails; the page shows what's saved.
  await supabase.from("employee_personal_details").upsert({ employee_id: data.id, ...employee.details });

  if (rate?.success) {
    const { error: rateError } = await supabase.from("employee_rates").insert({
      employee_id: data.id,
      daily_rate: peso(rate.data.dailyRate).toNumber(),
      effective_date: rate.data.effectiveDate,
    });
    if (rateError) {
      // The employee exists; say so instead of failing the whole form.
      revalidatePath("/employees");
      redirect(`/employees/${data.id}?note=rate-not-saved`);
    }
  }

  revalidatePath("/employees");
  if (identityError) redirect(`/employees/${data.id}?note=ids-not-saved`);
  redirect(`/employees/${data.id}?note=added`);
}

export async function updateEmployee(id: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, EMPLOYEE_FIELDS);
  const failed = (error: string): FormResult => ({ error, values: typed, at: Date.now() });

  const employee = parseEmployee(formData);
  if ("fields" in employee) return { fields: employee.fields, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { error } = await supabase.from("employees").update(employee.row).eq("id", id);
  if (error) return failed(explain(error, "edit employees"));
  const { error: identityError } = await supabase.from("employee_private").upsert({ employee_id: id, ...employee.identity });
  if (identityError) return failed(explain(identityError, "edit employees"));
  const { error: detailsError } = await supabase.from("employee_personal_details").upsert({ employee_id: id, ...employee.details });
  if (detailsError) return failed(explain(detailsError, "edit employees"));

  revalidatePath("/employees");
  revalidatePath(`/employees/${id}`);
  return { ok: "Saved.", values: typed, at: Date.now() };
}

export async function setEmployeeArchived(id: string, archived: boolean): Promise<FormResult> {
  if (!isId(id) || typeof archived !== "boolean") return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase
    .from("employees")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return { error: explain(error, archived ? "archive employees" : "restore employees"), at: Date.now() };

  revalidatePath("/employees");
  revalidatePath("/employees/archived");
  revalidatePath(`/employees/${id}`);
  return { ok: archived ? "Archived." : "Restored.", at: Date.now() };
}

// REC-1: an archived employee never in a cutoff and never linked to an account.
// The database refuses a used one and deletes their rates and details with them.
export async function deleteEmployee(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Choose an employee to delete.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_employee", { p_id: id });
  if (error?.code === "23503") {
    return { error: "This employee has payroll or other records, so they can only stay archived.", at: Date.now() };
  }
  if (error) return { error: explain(error, "delete employees"), at: Date.now() };

  revalidatePath("/employees");
  revalidatePath("/employees/archived");
  return { ok: "Employee deleted.", at: Date.now() };
}

// Why a new rate can't be saved (lib/rates.ts checkRate): it starts inside a
// cutoff, or a regular's is below the minimum wage. The database checks again.
// Adding an employee passes their type: it's their first rate, which may start
// mid-cutoff (PAY-2). Otherwise the employee's saved type is read.
async function rateRefusal(
  supabase: Awaited<ReturnType<typeof createClient>>,
  rate: { dailyRate: string; effectiveDate: string },
  employee: { employmentType: string } | { id: string },
) {
  const employeeId = "id" in employee ? employee.id : null;
  const [{ data: cutoffs }, { data: minimums }, { count }, { data: saved }] = await Promise.all([
    supabase.from("cutoffs").select("period_start, period_end, status").is("archived_at", null),
    supabase.from("minimum_wages").select("daily_rate, effective_date").is("archived_at", null),
    employeeId
      ? supabase.from("employee_rates").select("id", { count: "exact", head: true }).eq("employee_id", employeeId).is("archived_at", null)
      : { count: 0 },
    employeeId ? supabase.from("employees").select("employment_type").eq("id", employeeId).maybeSingle() : { data: null },
  ]);
  return checkRate(rate, {
    regular: (saved?.employment_type ?? ("employmentType" in employee ? employee.employmentType : null)) === "regular",
    first: count === 0,
    cutoffs: (cutoffs ?? []).map((c) => ({ periodStart: c.period_start, periodEnd: c.period_end, status: c.status })),
    minimums: (minimums ?? []).map((m) => ({ dailyRate: m.daily_rate, effectiveDate: m.effective_date })),
  });
}

export async function addEmployeeRate(employeeId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(employeeId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["dailyRate", "effectiveDate"]);
  const parsed = RateInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const refused = await rateRefusal(supabase, parsed.data, { id: employeeId });
  if (refused) return { error: refused, values: typed, at: Date.now() };
  const { error } = await supabase.from("employee_rates").insert({
    employee_id: employeeId,
    daily_rate: peso(parsed.data.dailyRate).toNumber(),
    effective_date: parsed.data.effectiveDate,
  });
  if (error) return { error: explain(error, "change pay rates"), values: typed, at: Date.now() };

  revalidatePath("/employees");
  revalidatePath(`/employees/${employeeId}`);
  return { ok: "Rate added.", at: Date.now() };
}

export async function archiveRate(rateId: string): Promise<FormResult> {
  if (!isId(rateId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.from("employee_rates").update({ archived_at: new Date().toISOString() }).eq("id", rateId);
  if (error) return { error: explain(error, "change pay rates"), at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Rate archived.", at: Date.now() };
}

const PayBasisInput = z.object({
  basis: z.enum(["fixed", "daily"], "Refresh the page and try again."),
  startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the cutoff it starts on."),
});

// PAY-28: fixed or daily pay from the first day of an open cutoff, or after the
// last cutoff. The database checks the start, that fixed pay is for a regular,
// and Payroll Edit.
export async function switchPayBasis(employeeId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(employeeId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["basis", "startDate"]);
  const parsed = PayBasisInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { error } = await supabase
    .from("employee_pay_basis")
    .insert({ employee_id: employeeId, basis: parsed.data.basis, start_date: parsed.data.startDate });
  if (error) return { error: explain(error, "change how employees are paid"), values: typed, at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  return { ok: parsed.data.basis === "fixed" ? "Switched to fixed pay." : "Switched to daily pay.", at: Date.now() };
}

// An unused switch is archived; the database refuses one an approved payslip used.
export async function removePayBasis(employeeId: string, id: string): Promise<FormResult> {
  if (!isId(employeeId) || !isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employee_pay_basis")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id)
    .is("archived_at", null)
    .select("id");
  if (error) return { error: explain(error, "change how employees are paid"), at: Date.now() };
  if (!data.length) return { error: denied("change how employees are paid"), at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  return { ok: "Switch removed.", at: Date.now() };
}

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------

// RLS skips a row it blocks without an error, so an update that returns no row
// was refused.
const denied = (what: string) => `You don't have permission to ${what}. Ask the Super Admin if you need it.`;

const DepartmentName = z.string().trim().min(1, "Enter the department name.").max(80, "Keep the name under 80 characters.");

// Opens the new department, so its colour and job designations come next.
export async function createDepartment(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["name"]);
  const parsed = DepartmentName.safeParse(typed.name);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { data, error } = await supabase.from("departments").insert({ name: parsed.data }).select("id").single();
  if (error) return { error: explain(error, "add departments"), values: typed, at: Date.now() };

  revalidatePath("/employees", "layout");
  redirect(`/employees/departments?department=${data.id}`, RedirectType.replace);
}

export async function renameDepartment(id: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["name"]);
  const parsed = DepartmentName.safeParse(typed.name);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { data, error } = await supabase.from("departments").update({ name: parsed.data }).eq("id", id).select("id");
  if (error) return { error: explain(error, "rename departments"), values: typed, at: Date.now() };
  if (!data.length) return { error: denied("rename departments"), values: typed, at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Renamed.", values: { name: parsed.data }, at: Date.now() };
}

// "Add new" on the employee form (REC-5): adds a designation to the picked
// department and returns its id, so the dropdown can select it.
const DesignationName = z.string().trim().min(1, "Enter the job designation.").max(80, "Keep the name under 80 characters.");

export async function addDesignation(departmentId: string, name: string): Promise<{ error?: string; id?: string; name?: string }> {
  if (!isId(departmentId)) return { error: "Choose a department first." };
  const parsed = DesignationName.safeParse(name);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("job_designations")
    .insert({ department_id: departmentId, name: parsed.data })
    .select("id")
    .single();
  if (error) return { error: explain(error, "add job designations") };

  revalidatePath("/employees", "layout");
  return { id: data.id, name: parsed.data };
}

// The Departments page (REC-2): add, rename, archive and restore a department's
// job designations. A duplicate name reads as it does for Add new.
export async function createDesignation(departmentId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["name"]);
  const added = await addDesignation(departmentId, typed.name);
  if (added.error) return { error: added.error, values: typed, at: Date.now() };
  return { ok: `${added.name} added.`, at: Date.now() };
}

export async function renameDesignation(id: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["name"]);
  const parsed = DesignationName.safeParse(typed.name);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { data, error } = await supabase.from("job_designations").update({ name: parsed.data }).eq("id", id).select("id");
  if (error) return { error: explain(error, "rename job designations"), values: typed, at: Date.now() };
  if (!data.length) return { error: denied("rename job designations"), values: typed, at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Renamed.", values: { name: parsed.data }, at: Date.now() };
}

// The Field staff mark (REC-2). Saved days keep the kind they were saved as.
export async function setFieldStaff(id: string, fieldStaff: boolean): Promise<FormResult> {
  if (!isId(id) || typeof fieldStaff !== "boolean") return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { data, error } = await supabase.from("job_designations").update({ field_staff: fieldStaff }).eq("id", id).select("id");
  if (error) return { error: explain(error, "change job designations"), at: Date.now() };
  if (!data.length) return { error: denied("change job designations"), at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: fieldStaff ? "Marked Field staff." : "Field staff mark removed.", at: Date.now() };
}

export async function archiveDesignation(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { count } = await supabase
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("job_designation_id", id)
    .in("status", ["active", "on_leave"])
    .is("archived_at", null);
  if (count) {
    return {
      error: `Move its ${count} ${count === 1 ? "employee" : "employees"} to another job designation first.`,
      at: Date.now(),
    };
  }

  const { data, error } = await supabase.from("job_designations").update({ archived_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error) return { error: explain(error, "archive job designations"), at: Date.now() };
  if (!data.length) return { error: denied("archive job designations"), at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Archived.", at: Date.now() };
}

export async function restoreDesignation(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { data, error } = await supabase.from("job_designations").update({ archived_at: null }).eq("id", id).select("id");
  if (error) return { error: explain(error, "restore job designations"), at: Date.now() };
  if (!data.length) return { error: denied("restore job designations"), at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Restored.", at: Date.now() };
}

const DepartmentColourInput = z.enum(DEPARTMENT_SWATCHES.map((s) => s.key) as [DepartmentColour, ...DepartmentColour[]], {
  message: "Choose one of the colours.",
});

export async function setDepartmentColour(id: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["colour"]);
  const parsed = DepartmentColourInput.safeParse(typed.colour);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, at: Date.now() };

  const supabase = await createClient();
  const { data, error } = await supabase.from("departments").update({ colour: parsed.data }).eq("id", id).select("id");
  if (error) return { error: explain(error, "change departments"), at: Date.now() };
  if (!data.length) return { error: denied("change departments"), at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Colour saved.", at: Date.now() };
}

// REC-1: an archived department no employee belongs to, archived employees
// included, can be deleted with its job designations. The database refuses a used one.
export async function deleteDepartment(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Choose a department to delete." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("departments").delete().eq("id", id).not("archived_at", "is", null).select("id");
  if (error?.code === "23503") {
    return { error: "Employees belong to this department, archived ones too, so it can only be archived.", at: Date.now() };
  }
  if (error) return { error: explain(error, "delete departments"), at: Date.now() };
  if (!data.length) return { error: denied("delete departments"), at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Department deleted.", at: Date.now() };
}

export async function archiveDepartment(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { count } = await supabase
    .from("employees")
    .select("id", { count: "exact", head: true })
    .eq("department_id", id)
    .is("archived_at", null);
  if (count) {
    return {
      error: `Move its ${count} ${count === 1 ? "employee" : "employees"} to another department first.`,
      at: Date.now(),
    };
  }

  const { data, error } = await supabase.from("departments").update({ archived_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error) return { error: explain(error, "archive departments"), at: Date.now() };
  if (!data.length) return { error: denied("archive departments"), at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Archived.", at: Date.now() };
}

export async function restoreDepartment(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { data, error } = await supabase.from("departments").update({ archived_at: null }).eq("id", id).select("id");
  if (error) return { error: explain(error, "restore departments"), at: Date.now() };
  if (!data.length) return { error: denied("restore departments"), at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Restored.", at: Date.now() };
}

// REC-8: Mark as released, once. The database saves the caller and the time.
export async function releaseCertificate(printId: string): Promise<FormResult> {
  if (!isId(printId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  // The value sent is ignored: the trigger sets released_at to now().
  const { data, error } = await supabase.from("certificate_prints").update({ released_at: new Date().toISOString() }).eq("id", printId).select("id");
  if (error) return { error: explain(error, "mark certificates as released"), at: Date.now() };
  if (!data.length) return { error: denied("mark certificates as released"), at: Date.now() };

  revalidatePath("/employees", "layout");
  return { ok: "Marked as released.", at: Date.now() };
}
