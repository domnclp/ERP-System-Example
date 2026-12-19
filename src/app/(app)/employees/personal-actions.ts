"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { type FormResult, explainDbError, isId, typedValues } from "@/lib/forms";
import { formatPeso, peso } from "@/lib/money";
import { loadMaternityPay } from "./data";

// Deliveries (REC-7), Confidential leave extensions and maternity leave periods
// (PAY-27). RLS lets only Payroll Approve read or write them. Sex, civil status
// and solo parent are saved with the employee form (actions.ts).

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const optionalText = (max: number, tooLong: string) => z.string().trim().max(max, tooLong).transform((v) => (v ? v : null));

const DeliveryInput = z.object({
  deliveredOn: z.string().trim().regex(DATE, "Choose the date of the delivery."),
  note: optionalText(200, "Keep the note under 200 characters."),
});

const ExtensionInput = z.object({
  extraDays: z.coerce.number("Enter the extra days as a whole number.").int("Enter the extra days as a whole number.").min(1, "Enter at least 1 extra day.").max(366, "Enter 366 days or fewer."),
  orderRef: z.string().trim().min(1, "Enter the protection order's reference.").max(80, "Keep the reference under 80 characters."),
});

const MaternityInput = z.object({
  startsOn: z.string().trim().regex(DATE, "Choose the first day of the leave."),
  days: z.enum(["105", "120", "60"], "Choose how long the leave is.").transform(Number),
  filedOn: z.string().trim().regex(DATE, "Choose the date she filed with SSS."),
});

const MaternityPayInput = z.object({
  benefit: z
    .string()
    .trim()
    .regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter the SSS maternity benefit in pesos, like 63000 or 63000.50.")
    .refine((v) => Number(v) > 0, "The benefit must be more than ₱0."),
  cutoffId: z.string().regex(/^[0-9a-f-]{36}$/i, "Choose the open cutoff to pay it on."),
});

const explain = (error: { code?: string; message: string }, what: string) => explainDbError(error, what);

export async function addDelivery(employeeId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(employeeId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["deliveredOn", "note"]);
  const parsed = DeliveryInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { error } = await supabase.from("deliveries").insert({ employee_id: employeeId, delivered_on: parsed.data.deliveredOn, note: parsed.data.note });
  if (error) return { error: explain(error, "add deliveries"), values: typed, at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  return { ok: "Delivery added.", at: Date.now() };
}

export async function setDeliveryArchived(employeeId: string, id: string, archived: boolean): Promise<FormResult> {
  if (!isId(employeeId) || !isId(id) || typeof archived !== "boolean") return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.from("deliveries").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  if (error) return { error: explain(error, archived ? "archive deliveries" : "restore deliveries"), at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  return { ok: archived ? "Delivery archived." : "Delivery restored.", at: Date.now() };
}

// Extra Confidential leave days a protection order gives for one year (PAY-27).
// Its reference is the only note kept (RA 9262 Sec. 44).
export async function addConfidentialExtension(employeeId: string, year: number, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(employeeId) || !Number.isInteger(year) || year < 2020 || year > 2100) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["extraDays", "orderRef"]);
  const parsed = ExtensionInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { error } = await supabase
    .from("confidential_leave_extensions")
    .insert({ employee_id: employeeId, year, extra_days: parsed.data.extraDays, order_ref: parsed.data.orderRef });
  if (error) return { error: explain(error, "add leave days"), values: typed, at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  return { ok: "Extra days added.", at: Date.now() };
}

export async function setConfidentialExtensionArchived(employeeId: string, id: string, archived: boolean): Promise<FormResult> {
  if (!isId(employeeId) || !isId(id) || typeof archived !== "boolean") return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.from("confidential_leave_extensions").update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id);
  if (error) return { error: explain(error, archived ? "archive leave days" : "restore leave days"), at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  return { ok: archived ? "Extra days archived." : "Extra days restored.", at: Date.now() };
}

// Records a maternity leave period. The database writes its days (PAY-27).
export async function addMaternityLeave(employeeId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(employeeId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["startsOn", "days", "filedOn"]);
  const parsed = MaternityInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("maternity_leave_periods")
    .insert({ employee_id: employeeId, starts_on: v.startsOn, days: v.days, filed_on: v.filedOn });
  if (error) return { error: explain(error, "record maternity leave"), values: typed, at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  // Her attendance days changed, and Payroll reads them.
  revalidatePath("/attendance", "layout");
  revalidatePath("/payroll", "layout");
  return { ok: "Maternity leave recorded. Her attendance days are filled.", at: Date.now() };
}

// Archives a wrong period; the database archives its days too.
export async function archiveMaternityLeave(employeeId: string, id: string): Promise<FormResult> {
  if (!isId(employeeId) || !isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.from("maternity_leave_periods").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: explain(error, "archive maternity leave"), at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  // Her attendance days changed, and Payroll reads them.
  revalidatePath("/attendance", "layout");
  revalidatePath("/payroll", "layout");
  return { ok: "Maternity leave archived.", at: Date.now() };
}

// Adds her maternity pay to an open cutoff (PAY-27): the maternity benefit
// advance and the salary differential, worked out here from her rates and the
// holidays. The database records them on the period, which then can't change.
export async function addMaternityPay(employeeId: string, periodId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(employeeId) || !isId(periodId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const typed = typedValues(formData, ["benefit", "cutoffId"]);
  const parsed = MaternityPayInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  const benefit = peso(parsed.data.benefit);

  const supabase = await createClient();
  const { data: period } = await supabase
    .from("maternity_leave_periods")
    .select("starts_on, days")
    .eq("id", periodId)
    .eq("employee_id", employeeId)
    .maybeSingle();
  if (!period) return { error: "This maternity leave wasn't found. Reload the page.", values: typed, at: Date.now() };
  const pay = await loadMaternityPay(employeeId, period, benefit);
  if (!pay) return { error: "She has no daily rate on some days of the period. Add her rate first.", values: typed, at: Date.now() };

  const { error } = await supabase.rpc("add_maternity_pay", {
    p_period: periodId,
    p_cutoff: parsed.data.cutoffId,
    p_benefit: benefit.toNumber(),
    p_differential: pay.differential.toNumber(),
  });
  if (error) return { error: explain(error, "add maternity pay"), values: typed, at: Date.now() };

  revalidatePath(`/employees/${employeeId}`);
  revalidatePath("/payroll", "layout");
  return { ok: `Added: the advance of ${formatPeso(benefit)} and a salary differential of ${formatPeso(pay.differential)}.`, at: Date.now() };
}
