import "server-only";
import type Decimal from "decimal.js";
import { addDays } from "@/lib/cutoffs";
import { maternityPay } from "@/lib/maternity-pay";
import { confidentialLeave, paternityLeave, soloParentLeave, soloParentWarning, statutoryKinds } from "@/lib/personal-details";
import type { RateRow } from "@/lib/rates";
import { selectAll } from "@/lib/select-all";
import { readData } from "@/lib/supabase/read-data";
import { createClient } from "@/lib/supabase/server";
import { loadHolidays, loadRestDays } from "../payroll/data";

export type DatedRate = RateRow & { id: string; createdAt: string };

// Active (non-archived) rates by employee, latest first. RLS returns nothing
// to admins without Payroll View, so callers check `canView`.
export async function loadRates() {
  const supabase = await createClient();
  const data = readData(await selectAll((from, to) =>
    supabase
      .from("employee_rates")
      .select("id, employee_id, daily_rate, effective_date, created_at")
      .is("archived_at", null)
      .order("effective_date", { ascending: false })
      .order("id")
      .range(from, to),
  ));

  const byEmployee = new Map<string, DatedRate[]>();
  for (const r of data) {
    const list = byEmployee.get(r.employee_id) ?? [];
    list.push({ id: r.id, dailyRate: r.daily_rate, effectiveDate: r.effective_date, createdAt: r.created_at });
    byEmployee.set(r.employee_id, list);
  }
  return byEmployee;
}

export async function loadDepartments() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("departments")
    .select("id, name, colour")
    .is("archived_at", null)
    .order("name");
  return data ?? [];
}

// Active job designations, for the form's list of the picked department (REC-5).
export async function loadDesignations() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("job_designations")
    .select("id, name, department_id")
    .is("archived_at", null)
    .order("name");
  return data ?? [];
}

// One employee's personal details, deliveries (REC-7) and maternity leave
// periods (PAY-27), newest first. RLS returns nothing without Payroll Approve,
// so callers check it first.
export async function loadPersonalDetails(employeeId: string) {
  const supabase = await createClient();
  const [details, deliveries, maternity] = await Promise.all([
    supabase
      .from("employee_personal_details")
      .select("sex, civil_status, solo_parent, solo_parent_id_no, solo_parent_id_expires")
      .eq("employee_id", employeeId)
      .maybeSingle(),
    supabase
      .from("deliveries")
      .select("id, delivered_on, note, archived_at")
      .eq("employee_id", employeeId)
      .order("delivered_on", { ascending: false })
      .order("id"),
    supabase
      .from("maternity_leave_periods")
      .select("id, starts_on, days, filed_on, archived_at, sss_benefit, paid_cutoff:cutoffs!paid_cutoff_id(period_start, period_end)")
      .eq("employee_id", employeeId)
      .order("starts_on", { ascending: false })
      .order("id"),
  ]);
  return { details: readData(details), deliveries: readData(deliveries) ?? [], maternity: readData(maternity) ?? [] };
}

// Open cutoffs, oldest first: where maternity pay can go (PAY-27).
export async function loadOpenCutoffs() {
  const supabase = await createClient();
  const result = await supabase.from("cutoffs").select("id, period_start, period_end").eq("status", "open").is("archived_at", null).order("period_start");
  return readData(result) ?? [];
}

// Her full pay for a maternity leave period and the salary differential for
// this SSS benefit (PAY-27). Null when a day in it has no rate.
export async function loadMaternityPay(employeeId: string, period: { starts_on: string; days: number }, benefit: Decimal.Value = 0) {
  const supabase = await createClient();
  const [restDays, holidays, rates] = await Promise.all([
    loadRestDays(),
    loadHolidays(period.starts_on, addDays(period.starts_on, period.days - 1)),
    supabase.from("employee_rates").select("daily_rate, effective_date").eq("employee_id", employeeId).is("archived_at", null),
  ]);
  return maternityPay({
    startsOn: period.starts_on,
    days: period.days,
    restDays: restDays ?? [0],
    holidays,
    rates: (readData(rates) ?? []).map((r) => ({ dailyRate: r.daily_rate, effectiveDate: r.effective_date })),
    benefit,
  });
}

// Statutory leave for the Leave table (PAY-27): the kinds they can have,
// paternity leave allowed and used for the latest delivery, solo parent leave
// and Confidential leave for the year (with its extensions), and the dates
// taken in the year, special leave for women, the maternity leave allocation
// and maternity leave included. It reads personal details, so only Payroll
// Approve calls it.
export async function loadStatutoryLeave(employeeId: string, year: number, today: string) {
  const supabase = await createClient();
  const [{ details, deliveries, maternity }, days, employee, extensions] = await Promise.all([
    loadPersonalDetails(employeeId),
    supabase
      .from("attendance_days")
      .select("work_date, status")
      .eq("employee_id", employeeId)
      .in("status", ["paternity_leave", "solo_parent_leave", "vawc_leave", "special_leave_women", "maternity_leave_allocation", "maternity_leave"])
      .is("archived_at", null)
      .order("work_date"),
    supabase.from("employees").select("hire_date").eq("id", employeeId).maybeSingle(),
    supabase
      .from("confidential_leave_extensions")
      .select("id, extra_days, order_ref, archived_at")
      .eq("employee_id", employeeId)
      .eq("year", year)
      .order("created_at"),
  ]);
  const taken = (status: string) => (readData(days) ?? []).filter((d) => d.status === status).map((d) => d.work_date);
  const inYear = (dates: string[]) => dates.filter((t) => t.startsWith(`${year}-`));
  const solo = inYear(taken("solo_parent_leave"));
  const confidential = inYear(taken("vawc_leave"));
  const orders = readData(extensions) ?? [];
  const live = deliveries.filter((x) => !x.archived_at);
  return {
    // A delivery her own maternity leave covers gives no allocation (PAY-27).
    kinds: statutoryKinds(
      details && { sex: details.sex, civilStatus: details.civil_status, soloParent: details.solo_parent },
      live.filter((x) => !maternity.some((m) => !m.archived_at && x.delivered_on >= m.starts_on && x.delivered_on <= addDays(m.starts_on, m.days - 1))).length,
    ),
    paternity: {
      ...paternityLeave(
        details && { sex: details.sex, civilStatus: details.civil_status },
        live.map((x) => x.delivered_on),
        taken("paternity_leave"),
        today,
      ),
      dates: inYear(taken("paternity_leave")),
    },
    soloParent: {
      ...soloParentLeave(details && { soloParent: details.solo_parent }, readData(employee)?.hire_date ?? null, solo, today),
      soloParent: !!details?.solo_parent,
      warning: details && soloParentWarning({ soloParent: details.solo_parent, idNo: details.solo_parent_id_no, idExpires: details.solo_parent_id_expires }, today),
      dates: solo,
    },
    confidential: {
      ...confidentialLeave(details, orders.filter((x) => !x.archived_at).reduce((n, x) => n + x.extra_days, 0), confidential),
      extensions: orders,
      dates: confidential,
    },
    specialDates: inYear(taken("special_leave_women")),
    allocationDates: inYear(taken("maternity_leave_allocation")),
    maternityDates: inYear(taken("maternity_leave")),
  };
}

// An employee's government loans (PAY-4), newest first. RLS returns none
// without Payroll View.
export async function loadGovernmentLoans(employeeId: string) {
  const supabase = await createClient();
  const result = await supabase
    .from("government_loans")
    .select("id, kind, monthly_amount, first_month, last_month, archived_at")
    .eq("employee_id", employeeId)
    .order("first_month", { ascending: false })
    .order("id");
  return readData(result) ?? [];
}
