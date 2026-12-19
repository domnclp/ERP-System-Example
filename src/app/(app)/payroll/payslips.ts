import "server-only";
import { cache } from "react";
import type { ContributionRow, ContributionTable } from "@/lib/contributions";
import { addDays, type CutoffHalf } from "@/lib/cutoffs";
import { formatDate, formatPeriod, todayInManila } from "@/lib/dates";
import { annualLeaveLeft, buildCutoffPayroll, cashedOutDays, byName, summarize, type CutoffPayroll, type PayrollEmployee, type PayrollSnapshot } from "@/lib/cutoff-payroll";
import { finalCutoff } from "@/lib/final-cutoff";
import type { GovernmentLoanKind } from "@/lib/government-loans";
import { holidaysPaidBefore } from "@/lib/holiday-pay";
import { fromSaved, tookOf, type AdjustmentKind, type Payslip, type FirstTook, type SavedPayslip } from "@/lib/payslip";
import { sum } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { readData } from "@/lib/supabase/read-data";
import { selectAll } from "@/lib/select-all";
import type { WithholdingRow, WithholdingTable } from "@/lib/withholding";
import { loadRates } from "../employees/data";
import { loadThirteenthMonth } from "./yearly-data";
import { loadCutoffAttendance, loadHolidays, loadLookback, loadMaternityPeriods, loadMinimumWages, loadPayBases, loadPayrollSettings } from "./data";

export { loadPayrollSettings };

export { AGENCIES as CONTRIBUTIONS, type Agency as ContributionKind } from "@/lib/contributions";

// Every contribution table version in force or kept, newest first.
export const loadContributionTables = cache(async (): Promise<ContributionTable[]> => {
  const supabase = await createClient();
  const data = readData(await selectAll((from, to) =>
    supabase.from("contribution_tables")
      .select("id, agency, effective_date, rows")
      .is("archived_at", null)
      .order("effective_date", { ascending: false }).order("id").range(from, to),
  ));
  return data.map((t) => ({ id: t.id, agency: t.agency, effectiveDate: t.effective_date, rows: t.rows as unknown as ContributionRow[] }));
});

// Every withholding table version in force or kept: the semi-monthly table
// each cutoff uses (PAY-14), or the annual one the year-end adjustment uses (PAY-23).
export const loadWithholdingTables = cache(async (kind: "semi_monthly" | "annual" = "semi_monthly"): Promise<WithholdingTable[]> => {
  const supabase = await createClient();
  const data = readData(await selectAll((from, to) =>
    supabase.from("withholding_tables")
      .select("id, effective_date, rows")
      .eq("kind", kind)
      .is("archived_at", null)
      .order("effective_date", { ascending: false }).order("id").range(from, to),
  ));
  return data.map((t) => ({ id: t.id, effectiveDate: t.effective_date, rows: t.rows as unknown as WithholdingRow[] }));
});

// Approved and locked cutoffs, by the date each looks a table up on: a table
// version one of them used is locked (lib/table-rows.ts `firstUse`).
export const loadApprovedCutoffs = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("cutoffs").select("period_end, pay_month").in("status", ["approved", "locked"]).is("archived_at", null);
  return {
    withholding: (data ?? []).map((c) => ({ on: c.period_end, end: c.period_end })),
    contributions: (data ?? []).map((c) => ({ on: c.pay_month, end: c.period_end })),
  };
});

export type PayslipEmployee = PayrollEmployee & {
  employee_no: string;
  job_designation: string | null;
  departments: { name: string; colour: string } | null;
  /** For the register's missing-ID flag (REC-6). */
  sss_no: string | null;
  philhealth_no: string | null;
  pagibig_no: string | null;
  tin: string | null;
};

export type PayslipRow = CutoffPayroll<PayslipEmployee>["rows"][number];

const EMPLOYEE_FIELDS =
  "id, employee_no, first_name, last_name, name_extension, status, employment_type, hire_date, separated_on, separation_reason, ...job_designations(job_designation:name), department_id, archived_at, departments(name, colour), ...employee_private(sss_no, philhealth_no, pagibig_no, tin)";

// A cutoff's payroll: its payslips and their summary (lib/cutoff-payroll.ts).
// Once approved, the payslips saved at approval; before that, worked out from
// what's entered now. Only approval passes live: true, to save them. Null
// before the payroll settings exist.
export async function loadCutoffPayroll(
  cutoff: { id: string; period_start: string; period_end: string; pay_month: string; half: CutoffHalf; status?: string },
  { live = false }: { live?: boolean } = {},
): Promise<CutoffPayroll<PayslipEmployee> | null> {
  const supabase = await createClient();
  const period = { start: cutoff.period_start, end: cutoff.period_end };
  const employees = selectAll((from, to) =>
    supabase.from("employees").select(EMPLOYEE_FIELDS).order("id").range(from, to),
  );

  if (!live && (cutoff.status === "approved" || cutoff.status === "locked")) {
    const [saved, people] = await Promise.all([
      selectAll((from, to) =>
        supabase
          .from("payslips")
          .select(`lines, employees(${EMPLOYEE_FIELDS})`)
          .eq("cutoff_id", cutoff.id)
          .is("archived_at", null)
          .order("id").range(from, to),
      ),
      employees,
    ]);
    const rows = readData(saved)
      .filter((r) => r.employees)
      .map((r) => ({ employee: r.employees!, payslip: fromSaved(r.lines as unknown as SavedPayslip) }))
      .sort((a, b) => byName(a.employee, b.employee));
    return { rows, source: "saved", summary: summarize(rows, readData(people), period) };
  }

  // Settings and attendance are cached per request, so the cutoff page that
  // also shows them reads each once. Holidays run one day past the end, to
  // price overtime past midnight on the last day (PAY-11).
  const monthEnd = addDays(`${addDays(cutoff.pay_month, 31).slice(0, 7)}-01`, -1);
  const [settings, holidays, attendance, rates, payBasis, contributions, withholdingTables, people, adjustments, minimumWages, previous, maternity, governmentLoans] = await Promise.all([
    loadPayrollSettings(),
    loadHolidays(cutoff.period_start, addDays(cutoff.period_end, 1)),
    loadCutoffAttendance({ id: cutoff.id, start: cutoff.period_start, end: cutoff.period_end, status: cutoff.status }),
    loadRates(),
    loadPayBases(),
    monthContributions(cutoff),
    loadWithholdingTables(),
    employees,
    selectAll((from, to) =>
      supabase
        .from("adjustments")
        .select("employee_id, amount, reason, kind, taxable, maternity_leave_period_id")
        .eq("cutoff_id", cutoff.id)
        .is("archived_at", null)
        .order("created_at").order("id").range(from, to),
    ),
    loadMinimumWages(),
    supabase
      .from("cutoffs")
      .select("id, period_start, period_end, status")
      .lt("period_start", cutoff.period_start)
      .is("archived_at", null)
      .order("period_start", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // The whole pay month too: a leave day anywhere in it changes its contributions (PAY-4).
    loadMaternityPeriods(
      cutoff.period_start < cutoff.pay_month ? cutoff.period_start : cutoff.pay_month,
      cutoff.period_end > monthEnd ? cutoff.period_end : monthEnd,
    ),
    // The pay month's government loans (PAY-4); the builder decides which are deducted.
    selectAll((from, to) =>
      supabase
        .from("government_loans")
        .select("id, employee_id, kind, monthly_amount, first_month, last_month, archived_at")
        .is("archived_at", null)
        .lte("first_month", cutoff.pay_month)
        .gte("last_month", cutoff.pay_month)
        .order("created_at").order("id").range(from, to),
    ),
  ]);
  if (!settings) return null;
  const year = Number(cutoff.pay_month.slice(0, 4));
  const december = cutoff.half === "month_end" && cutoff.pay_month.slice(5, 7) === "12";
  const staff = readData(people);
  const leavers = staff.filter((e) => e.status === "separated" && !e.archived_at);
  const finalPay = new Set<string>();
  const records = leavers.length || december ? await loadFinalPayRecords() : null;
  if (records) {
    for (const e of leavers) if (finalCutoff(e, records.cutoffs, (records.paid.get(e.id) ?? []).map((f) => f.separatedOn))?.id === cutoff.id) finalPay.add(e.id);
  }
  // December's second cutoff and a final pay pay out unused service incentive leave (PAY-9),
  // final pay from the year of the last day of work.
  const leaveYear = (e: PayrollEmployee) => (finalPay.has(e.id) ? Number(e.separated_on!.slice(0, 4)) : year);
  const paysLeave = staff.filter((e) => december || finalPay.has(e.id));
  const annualLeave = records && paysLeave.length ? await loadAnnualLeave(paysLeave, leaveYear) : null;
  // December's second cutoff, or a leaver's final cutoff, squares the year's tax (PAY-23).
  const yearEnd = december || finalPay.size ? await loadYearSoFar(cutoff, year, december) : null;
  const lookback = await loadLookback(cutoff.period_start);
  // January's first cutoff pays last year's 13th-month shortfall (PAY-8).
  const thirteenthMonthTrueUp = cutoff.half === "first" && cutoff.pay_month.slice(5, 7) === "01" ? await loadTrueUp(year - 1) : null;
  // The previous cutoff's attendance only matters when a new minimum wage
  // started inside it: its regulars get a wage differential here (PAY-2).
  const p = readData(previous);
  const minimumInside = p && minimumWages.some((m) => m.effectiveDate > p.period_start && m.effectiveDate <= p.period_end);
  const [previousHolidays, previousAttendance, previousLookback, previousTypes, previousMaternity] = minimumInside
    ? await Promise.all([
        loadHolidays(p.period_start, addDays(p.period_end, 1)),
        loadCutoffAttendance({ id: p.id, start: p.period_start, end: p.period_end, status: p.status }),
        loadLookback(p.period_start),
        selectAll((from, to) =>
          supabase.from("payslips").select("employee_id, type:lines->>employmentType").eq("cutoff_id", p.id).is("archived_at", null).order("id").range(from, to),
        ),
        // Fixed pay's day count leaves its maternity leave out (PAY-28).
        loadMaternityPeriods(p.period_start, p.period_end),
      ])
    : [null, null, null, null, null];
  return buildCutoffPayroll({
    period,
    holidaysBefore: holidaysPaidBefore(cutoff.status ?? "open", todayInManila()),
    annualLeave,
    lookback,
    settings,
    holidays,
    attendance,
    rates,
    payBasis,
    minimumWages,
    previous: p && previousHolidays && previousAttendance ? { period: { start: p.period_start, end: p.period_end }, holidays: previousHolidays, attendance: previousAttendance, lookback: previousLookback, types: new Map(readData(previousTypes ?? { data: [] }).flatMap((r) => (r.type ? [[r.employee_id, r.type]] : []))), maternity: previousMaternity ?? undefined } : null,
    contributions,
    withholdingTables,
    yearEnd,
    finalPay,
    employees: staff,
    // The database's kind check holds it to AdjustmentKind.
    adjustments: readData(adjustments).map((a) => ({ ...a, kind: a.kind as AdjustmentKind })),
    maternity,
    // The database's kind check holds it to GovernmentLoanKind.
    governmentLoans: readData(governmentLoans).map((l) => ({ ...l, kind: l.kind as GovernmentLoanKind })),
    thirteenthMonthTrueUp,
  });
}

// Last year's 13th month earned and paid by employee, once it has a 13th-month payment (PAY-8).
async function loadTrueUp(year: number): Promise<PayrollSnapshot<PayrollEmployee>["thirteenthMonthTrueUp"]> {
  const { rows, stage, yearEnd } = await loadThirteenthMonth(year);
  if (stage !== "paid") return null;
  return {
    year,
    waitsFor: yearEnd ? null : formatDate(`${year}-12-31`),
    byEmployee: new Map(rows.map((r) => [r.employee.id, { basicPay: r.basic, paid: r.paidAtFinalPay.plus(r.payment?.amount ?? 0) }])),
  };
}

// What decides each leaver's final cutoff (PAY-26, lib/final-cutoff.ts): the
// cutoffs not archived, and each employee's saved final payslips with their
// last day of work and cutoff.
export const loadFinalPayRecords = cache(async () => {
  const supabase = await createClient();
  const [cutoffs, saved] = await Promise.all([
    selectAll((from, to) =>
      supabase.from("cutoffs").select("id, period_start, period_end, status").is("archived_at", null).order("id").range(from, to),
    ),
    selectAll((from, to) =>
      supabase
        .from("payslips")
        .select("employee_id, separated_on:lines->finalPay->>separatedOn, cutoffs(period_start, period_end, pay_month, pay_day)")
        .not("lines->finalPay", "is", null)
        .is("archived_at", null)
        .order("id").range(from, to),
    ),
  ]);
  const paid = new Map<string, { separatedOn: string; period: { start: string; end: string; payMonth: string; payDay: string } | null }[]>();
  for (const r of readData(saved)) {
    if (!r.separated_on) continue;
    const f = { separatedOn: r.separated_on, period: r.cutoffs && { start: r.cutoffs.period_start, end: r.cutoffs.period_end, payMonth: r.cutoffs.pay_month, payDay: r.cutoffs.pay_day } };
    paid.set(r.employee_id, [...(paid.get(r.employee_id) ?? []), f]);
  }
  return { cutoffs: readData(cutoffs), paid };
});

// The service incentive leave left of each employee paying it out, in their leave year,
// less days already cashed out that year: at an earlier final pay or on
// December's second cutoff (PAY-9, decision 22).
async function loadAnnualLeave(employees: PayrollEmployee[], leaveYear: (e: PayrollEmployee) => number) {
  const supabase = await createClient();
  const years = [...new Set(employees.map(leaveYear))];
  const saved = readData(await selectAll((from, to) =>
    supabase
      .from("payslips")
      .select("employee_id, unused_leave_days:lines->>unusedLeaveDays, separated_on:lines->finalPay->>separatedOn, cutoffs(pay_month)")
      .neq("lines->>unusedLeaveDays", "0")
      .is("archived_at", null)
      .order("id").range(from, to),
  )).map((r) => ({ employeeId: r.employee_id, days: Number(r.unused_leave_days ?? 0), separatedOn: r.separated_on, payMonth: r.cutoffs?.pay_month ?? "" }));
  const loaded = await Promise.all(
    years.map(async (y) => {
      const ids = new Set(employees.filter((e) => leaveYear(e) === y).map((e) => e.id));
      const rows = readData(await selectAll((from, to) =>
        supabase.rpc("leave_balances_for_year", { p_year: y }).order("employee_id").order("kind").range(from, to),
      ));
      return [...annualLeaveLeft(rows.filter((b) => ids.has(b.employee_id)), cashedOutDays(saved, y))];
    }),
  );
  return new Map(loaded.flat());
}

// Each employee's taxable pay, tax withheld, basic pay, other benefits and 13th month paid at
// final pay saved on the pay
// year's cutoffs before this one, the annual table, and the first earlier
// cutoff that isn't approved yet, and previous employers' figures (PAY-23).
async function loadYearSoFar(
  cutoff: { id: string; period_start: string },
  year: number,
  december: boolean,
): Promise<PayrollSnapshot<PayrollEmployee>["yearEnd"]> {
  const supabase = await createClient();
  const [cutoffs, saved, annualTables, previous, payments] = await Promise.all([
    supabase
      .from("cutoffs")
      .select("id, period_end, status")
      .gte("pay_month", `${year}-01-01`)
      .lte("pay_month", `${year}-12-31`)
      .lt("period_start", cutoff.period_start)
      .is("archived_at", null)
      .order("period_start"),
    loadSavedPayslips(`${year}-01-01`, `${year}-12-31`),
    loadWithholdingTables("annual"),
    loadPreviousEmployerPay(year),
    loadThirteenthMonthPayments(year),
  ]);
  const earlier = readData(cutoffs) ?? [];
  const ids = new Set(earlier.map((c) => c.id));
  const open = earlier.find((c) => c.status !== "approved" && c.status !== "locked");
  const sofar = new Map<string, Payslip[]>();
  for (const r of saved) if (ids.has(r.cutoffId)) sofar.set(r.employee.id, [...(sofar.get(r.employee.id) ?? []), r.payslip]);
  return {
    december,
    waitsFor: open ? formatDate(open.period_end) : null,
    sofar: new Map(
      [...sofar].map(([id, slips]) => [
        id,
        {
          taxablePay: sum(slips.map((p) => p.taxablePay ?? 0)),
          withheld: sum(slips.map((p) => p.withholdingTax)),
          basicPay: sum(slips.map((p) => p.basicPay)),
          otherBenefits: sum(slips.map((p) => p.otherBenefits)),
          thirteenthMonth: sum(slips.map((p) => p.earnings?.thirteenthMonth ?? 0)),
        },
      ]),
    ),
    previous,
    annualTables,
    payments: payments && new Map([...payments].map(([id, r]) => [id, String(r.amount)])),
  };
}

// What previous employers paid and withheld in a year, by employee (PAY-23).
export const loadPreviousEmployerPay = cache(async (year: number) => {
  const supabase = await createClient();
  const data = readData(await selectAll((from, to) =>
    supabase.from("previous_employer_pay")
      .select("employee_id, taxable_pay, tax_withheld")
      .eq("year", year)
      .is("archived_at", null)
      .order("id").range(from, to),
  ));
  return new Map(data.map((r) => [r.employee_id, { taxablePay: String(r.taxable_pay), withheld: String(r.tax_withheld) }]));
});

// A year's 13th-month payment by employee (PAY-8), or null when the year has none.
export const loadThirteenthMonthPayments = cache(async (year: number) => {
  const supabase = await createClient();
  const data = readData(await selectAll((from, to) =>
    supabase
      .from("thirteenth_month_payments")
      .select("employee_id, basic_pay, estimated_days, daily_rate, amount, paid_on")
      .eq("year", year)
      .order("id").range(from, to),
  ));
  return data.length ? new Map(data.map((r) => [r.employee_id, r])) : null;
});

const REPORT_EMPLOYEE_FIELDS =
  "id, employee_no, first_name, middle_name, last_name, name_extension, status, separated_on, ...employee_private(sss_no, philhealth_no, pagibig_no, tin, home_address, birth_date), hire_date, departments(name, colour)";

// The saved payslips of every cutoff whose marked month falls between `from`
// and `to`, for the reports (PAY-8, PAY-10, PAY-21), or one employee's for the
// copy of their record (REC-9). Each is read back with fromSaved, so
// only lib/payslip.ts knows the older stored versions.
export const loadSavedPayslips = cache(async (from: string, to: string, employeeId?: string) => {
  const supabase = await createClient();
  const data = readData(await selectAll((start, end) => {
    const q = supabase
      .from("payslips")
      .select(`lines, cutoffs!inner(id, pay_month, period_start, period_end), employees(${REPORT_EMPLOYEE_FIELDS})`)
      .is("archived_at", null)
      .is("cutoffs.archived_at", null)
      .in("cutoffs.status", ["approved", "locked"])
      .gte("cutoffs.pay_month", from)
      .lte("cutoffs.pay_month", to);
    return (employeeId ? q.eq("employee_id", employeeId) : q).order("id").range(start, end);
  }));
  return data
    .filter((r) => r.employees)
    .map((r) => ({ cutoffId: r.cutoffs.id, payMonth: r.cutoffs.pay_month, periodStart: r.cutoffs.period_start, periodEnd: r.cutoffs.period_end, employee: r.employees!, payslip: fromSaved(r.lines as unknown as SavedPayslip) }));
});

// A month's contributions are split between its first and second cutoffs
// (PAY-4, contribution-split ticket 03), both on the tables in force on the
// month's first day. The first cutoff learns which cutoff takes the rest; the
// month end gets what the first cutoff saved for each employee, or, while the
// first isn't approved yet, which one it waits for.
async function monthContributions(
  cutoff: { id: string; pay_month: string; half: CutoffHalf },
): Promise<PayrollSnapshot<PayrollEmployee>["contributions"]> {
  const supabase = await createClient();
  const [monthResult, tables] = await Promise.all([
    supabase
      .from("cutoffs")
      .select("id, period_start, period_end, status, half")
      .eq("pay_month", cutoff.pay_month)
      .neq("id", cutoff.id)
      .is("archived_at", null),
    loadContributionTables(),
  ]);
  const month = readData(monthResult) ?? [];
  const label = (m: { period_start: string; period_end: string }) => formatPeriod(m.period_start, m.period_end);
  const on = cutoff.pay_month;
  if (cutoff.half === "first") {
    const end = month.find((m) => m.half === "month_end");
    return { half: "first", tables, on, takenOn: end ? label(end) : null };
  }
  const first = month.find((m) => m.half === "first");
  if (!first) return { half: "month_end", tables, on, first: null };
  if (first.status === "open" || first.status === "in_review") return { waitsFor: label(first) };

  const saved = readData(await selectAll((from, to) =>
    supabase.from("payslips").select("employee_id, lines")
      .eq("cutoff_id", first.id).is("archived_at", null).order("id").range(from, to),
  ));
  const took = new Map<string, FirstTook>();
  for (const r of saved) {
    const lines = r.lines as unknown as SavedPayslip;
    took.set(r.employee_id, tookOf(fromSaved(lines), (lines.v ?? 1) < 20));
  }
  return { half: "month_end", tables, on, first: { label: label(first), took } };
}
