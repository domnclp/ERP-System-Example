import Decimal from "decimal.js";
import type { ContributionTable } from "./contributions";
import { savedDay, workDayOf, type AttendanceStatus } from "./attendance";
import { attendanceTotals } from "./attendance-totals";
import { addDays, cutoffDays, type Holiday } from "./cutoffs";
import { monthsLeft, type GovernmentLoanKind } from "./government-loans";
import { lookbackDays } from "./holiday-pay";
import { computePayslip, cutoffTotals, deductionParts, type AdjustmentKind, type FirstTook, type Payslip, type PayslipInput } from "./payslip";
import type { EmploymentType, SeparationReason } from "./labels";
import { expectedInCutoff, hiredBy, keptBale } from "./cutoff-membership";
import { fixedDayCount } from "./fixed-days";
import { formatDayMonth } from "./dates";
import { formatPeso, peso } from "./money";
import { minimumOn, payBasisOn, rateOn, type PayBasisRow, type RateRow } from "./rates";
import type { WithholdingTable } from "./withholding";
import { thirteenthMonth } from "./yearly";

// A cutoff's payroll (cutoff-payroll ticket 01): who is paid, each payslip, and
// the summary every screen and approval reads. Pure: the loader in
// payroll/payslips.ts reads the rows and passes them in.

export type PayrollEmployee = {
  id: string;
  first_name: string;
  last_name: string;
  name_extension: string | null;
  status: string;
  employment_type: EmploymentType;
  hire_date: string | null;
  /** The last day of work, for a separated employee only. */
  separated_on: string | null;
  separation_reason: SeparationReason | null;
  department_id: string | null;
  archived_at: string | null;
};

export type PayrollSnapshot<E extends PayrollEmployee> = {
  period: { start: string; end: string };
  /** Holidays before this date are paid with nothing entered: today while the cutoff is open, all of them after (holiday-pay.ts holidaysPaidBefore). */
  holidaysBefore: string;
  /**
   * Service incentive leave for the year, from annualLeaveLeft: what's left is paid out
   * (PAY-9). Everyone's on December's second cutoff, paid to everyone not
   * separated; on another cutoff only those whose final pay it is.
   */
  annualLeave?: Map<string, { allowed: number; used: number }> | null;
  /**
   * The holidays and attendance of the days just before the period, so an
   * absence there can block a regular holiday early in the cutoff (PAY-17).
   */
  lookback?: { holidays: Holiday[]; days: Map<string, { work_date: string; status: AttendanceStatus }[]> } | null;
  settings: {
    rest_days: number[];
    work_start: string;
    work_end: string;
    morning_end: string;
    afternoon_start: string;
    morning_break_start: string;
    morning_break_end: string;
    afternoon_break_start: string;
    afternoon_break_end: string;
    grace_minutes: number;
    night_differential_percent: number;
  };
  /** The period's holidays and the day after's, for overtime past midnight on the last day (PAY-11). */
  holidays: Holiday[];
  attendance: {
    days: Map<string, { work_date: string; status: AttendanceStatus; morning_in: string | null; morning_out: string | null; afternoon_in: string | null; afternoon_out: string | null; ends_next_day?: boolean; field_day?: boolean; excused: boolean; late_decision?: string | null; undertime_decision?: string | null; overtime_decision?: string | null; overtime_minutes?: number | null }[]>;
    bale: Map<string, { days: Decimal.Value; decision?: string | null }[]>;
    overtime: Map<string, { minutes: number; status: string; work_date: string }[]>;
  };
  rates: Map<string, RateRow[]>;
  /** Pay basis switches by employee (PAY-28): the basis on the period start decides how the cutoff pays them. None means daily pay. */
  payBasis?: Map<string, PayBasisRow[]> | null;
  /** Minimum wage versions (contribution-split ticket 04): one in force on the period end holds regulars below it back. */
  minimumWages: RateRow[];
  /**
   * The cutoff just before this one. When a new minimum wage started inside
   * it, each regular below that minimum gets a wage differential here.
   * `types` holds the employment type each saved payslip there had (once approved).
   */
  previous?: { period: { start: string; end: string }; holidays: Holiday[]; attendance: PayrollSnapshot<E>["attendance"]; lookback?: PayrollSnapshot<E>["lookback"]; types?: Map<string, string>; maternity?: PayrollSnapshot<E>["maternity"] } | null;
  /** As computePayslip takes it, with what the month's first cutoff saved for each employee at month end. */
  contributions:
    | { half: "first"; tables: ContributionTable[]; on: string; takenOn: string | null }
    | { half: "month_end"; tables: ContributionTable[]; on: string; first: { label: string; took: Map<string, FirstTook> } | null }
    | { waitsFor: string };
  withholdingTables: WithholdingTable[];
  /**
   * The year-end tax adjustment (PAY-23), loaded when this cutoff could make
   * one: December's second cutoff (`december`), or one paying a separated
   * employee their final pay. `sofar` holds each employee's saved taxable pay,
   * tax withheld, basic pay, other benefits and 13th month paid at an earlier final pay from
   * the pay year's earlier cutoffs, and
   * `previous` what a previous employer paid and withheld this year; `waitsFor`
   * names an earlier cutoff that isn't approved yet.
   */
  yearEnd?: {
    december: boolean;
    waitsFor: string | null;
    sofar: Map<string, { taxablePay: Decimal.Value; withheld: Decimal.Value; basicPay: Decimal.Value; otherBenefits?: Decimal.Value; thirteenthMonth?: Decimal.Value }>;
    previous: Map<string, { taxablePay: Decimal.Value; withheld: Decimal.Value }>;
    annualTables: WithholdingTable[];
    /** The pay year's 13th-month payment by employee (PAY-8); null when the year has none. */
    payments?: Map<string, Decimal.Value> | null;
  } | null;
  /**
   * January's first cutoff only, when last year has a 13th-month payment
   * (PAY-8): each employee's basic pay that year and the 13th month paid (the
   * payment plus any at final pay). `waitsFor` names last year's December
   * second cutoff while it isn't approved.
   */
  thirteenthMonthTrueUp?: { year: number; waitsFor: string | null; byEmployee: Map<string, { basicPay: Decimal.Value; paid: Decimal.Value }> } | null;
  /**
   * The separated employees whose final cutoff this is (PAY-26,
   * lib/final-cutoff.ts): on it with nothing entered, with the year-end
   * adjustment and the final pay heading.
   */
  finalPay?: Set<string> | null;
  /** Every employee, archived ones included: this decides who is paid. */
  employees: E[];
  /** `maternity_leave_period_id` is set on the two adjustments maternity pay adds. */
  adjustments: { employee_id: string; amount: Decimal.Value; reason: string; kind?: AdjustmentKind; taxable?: boolean; maternity_leave_period_id?: string | null }[];
  /** Every government loan, archived ones included: the pay month decides which are deducted (PAY-4). */
  governmentLoans?: { id: string; employee_id: string; kind: GovernmentLoanKind; monthly_amount: Decimal.Value; first_month: string; last_month: string; archived_at: string | null }[];
  /** Maternity leave periods by employee, those touching the cutoff or its pay month: no holiday pay inside one (PAY-27), and the month's contributions (PAY-4). */
  maternity?: Map<string, { start: string; end: string }[]>;
};

export type CutoffPayroll<E extends { id: string }> = {
  rows: { employee: E; payslip: Payslip }[];
  /** Saved at approval, or worked out from what's entered now. */
  source: "saved" | "live";
  summary: ReturnType<typeof summarize<E>>;
};

/**
 * Each employee's service incentive leave from the year's leave balances. Sick leave is
 * never paid out, and days already cashed out at an earlier final pay that
 * year count as used (PAY-9, final-pay decision 22).
 */
export function annualLeaveLeft(
  balances: { employee_id: string; kind: string; allowed: number | string; used: number }[],
  cashedOut: (employeeId: string) => number,
) {
  return new Map(
    balances
      .filter((b) => b.kind === "annual")
      .map((b) => [b.employee_id, { allowed: Number(b.allowed), used: b.used + cashedOut(b.employee_id) }]),
  );
}

/**
 * Days of a leave year already cashed out on saved payslips (PAY-9): a final
 * pay counts in the year of its last day of work, December's payout in its
 * pay year. So a leaver whose final cutoff comes after December's isn't paid
 * the year's leave twice.
 */
export function cashedOutDays(saved: { employeeId: string; days: number; separatedOn: string | null; payMonth: string }[], year: number) {
  const inYear = saved.filter((s) => (s.separatedOn ?? s.payMonth).startsWith(`${year}-`));
  return (employeeId: string) => inYear.filter((s) => s.employeeId === employeeId).reduce((n, s) => n + s.days, 0);
}

// Unused service incentive leave to pay out: the whole remaining balance, to an employee
// still on the payroll or on their final pay (PAY-9).
// The two adjustments maternity pay adds (PAY-27) are told apart by the reason add_maternity_pay writes.
// shortcut: matches the database's wording, move to an adjustment kind if that wording ever changes.
const maternityPayOf = (a: PayrollSnapshot<PayrollEmployee>["adjustments"][number]) =>
  !a.maternity_leave_period_id ? undefined : a.reason.startsWith("Salary differential, ") ? ("differential" as const) : ("advance" as const);

// Fixed pay gets no unused service incentive leave (PAY-28).
function unusedLeave<E extends PayrollEmployee>(s: PayrollSnapshot<E>, e: E) {
  const a = s.annualLeave?.get(e.id);
  if (!a || (e.status === "separated" && !s.finalPay?.has(e.id)) || onFixedPay(s, e)) return 0;
  return Math.max(a.allowed - a.used, 0);
}

/** On fixed pay on the period start (PAY-28). */
const onFixedPay = <E extends PayrollEmployee>(s: PayrollSnapshot<E>, e: E) => payBasisOn(s.period.start, s.payBasis?.get(e.id) ?? []) === "fixed";

// Each employee's payslip input for a snapshot's cutoff. `cutoff` is the whole
// cutoff when the snapshot's period is only part of it (a wage differential).
function inputsFor<E extends PayrollEmployee>(s: PayrollSnapshot<E>, cutoff = s.period) {
  const days = cutoffDays(s.period.start, s.period.end, s.settings.rest_days, s.holidays).days;
  const after = addDays(s.period.end, 1);
  const dayAfter = cutoffDays(after, after, s.settings.rest_days, s.holidays).days[0];
  const lb = s.lookback;
  const daysBefore = lb ? lookbackDays(s.period.start, s.settings.rest_days, lb.holidays) : undefined;
  const work = workDayOf(s.settings);
  const c = s.contributions;
  const final = (e: E) => !!s.finalPay?.has(e.id);
  const month = ("on" in c ? c.on : s.period.end).slice(0, 7);
  const contributionsOf = (e: E): PayslipInput["contributions"] =>
    // Final pay in a later month than the last day of work takes none; on the
    // month's first cutoff it works out the whole month, like a second cutoff (decision 21).
    final(e) && e.separated_on!.slice(0, 7) < month ? { none: "No contributions: the last day of work was in an earlier month." }
    : "half" in c && c.half === "first" && final(e) ? { half: "month_end", tables: c.tables, on: c.on, first: null }
    : "first" in c ? { ...c, first: c.first && { label: c.first.label, took: tookOnFirst(c.first.took.get(e.id)) } }
    : c;
  const minimumWage = minimumOn(s.period.end, s.minimumWages);
  const ye = s.yearEnd;
  // A regular on December's second cutoff, or on their final cutoff only (PAY-23),
  // and a non-regular who had tax withheld as a regular earlier in the year.
  // A leaver's December adjustment after their final pay gets none (PAY-26).
  const paymentOf = (e: E) => (ye?.payments ? (ye.payments.get(e.id) ?? 0) : null);
  const yearEndOf = (e: E): PayslipInput["yearEnd"] =>
    ye && (e.employment_type === "regular" || new Decimal(ye.sofar.get(e.id)?.withheld ?? 0).greaterThan(0)) && ((ye.december && e.status !== "separated") || final(e))
      ? { taxablePay: 0, withheld: 0, basicPay: 0, ...ye.sofar.get(e.id), payment: paymentOf(e), previous: ye.previous.get(e.id) ?? null, annualTables: ye.annualTables, waitsFor: ye.waitsFor }
      : null;
  return (e: E): PayslipInput => {
    const saved = s.attendance.days.get(e.id) ?? [];
    const totals = attendanceTotals({ days: saved, bale: s.attendance.bale.get(e.id) ?? [], overtime: s.attendance.overtime.get(e.id) ?? [] }, work, false);
    return {
      periodEnd: s.period.end,
      days,
      dayAfter,
      entries: [
        // Only to look back from a holiday; the payslip pays the period's days alone.
        ...(lb?.days.get(e.id) ?? []).map((d) => savedDay(d).entry),
        ...saved.map((d) => savedDay(d).entry),
      ],
      daysBefore,
      rates: s.rates.get(e.id) ?? [],
      contributions: contributionsOf(e),
      baleDays: totals.baleDays,
      withholdingTables: s.withholdingTables,
      employmentType: e.employment_type,
      minimumWage,
      adjustments: s.adjustments.filter((a) => a.employee_id === e.id).map((a) => ({ amount: String(a.amount), reason: a.reason, kind: a.kind, taxable: a.taxable, maternityPay: maternityPayOf(a) })),
      overtime: totals.approvedOvertime,
      work,
      separatedOn: e.separated_on,
      maternity: s.maternity?.get(e.id),
      yearEnd: yearEndOf(e),
      finalPay: final(e) ? { reason: e.separation_reason!, separatedOn: e.separated_on! } : null,
      // Active in the pay month, not archived. A leaver paid after their final pay takes none: the agency bills them.
      governmentLoans: e.status === "separated" && !final(e) ? [] : (s.governmentLoans ?? [])
        .filter((l) => l.employee_id === e.id && !l.archived_at && l.first_month.slice(0, 7) <= month && month <= l.last_month.slice(0, 7))
        .map((l) => ({ id: l.id, kind: l.kind, monthly: String(l.monthly_amount), monthsLeft: monthsLeft({ firstMonth: l.first_month, lastMonth: l.last_month }, `${month}-01`) - 1 })),
      // Final pay pays the 13th month so far, less what an earlier final pay or the 13th-month payment paid (PAY-8).
      // Fixed pay's day count (PAY-28): none outside their employment, such as a correction paid after final pay.
      fixedDays: !onFixedPay(s, e)
        ? null
        : fixedDayCount({ period: cutoff, from: s.period.start, restDays: s.settings.rest_days, hireDate: e.hire_date, separatedOn: e.separated_on, maternity: s.maternity?.get(e.id) }),
      thirteenthMonth: final(e) ? { basicPay: ye?.sofar.get(e.id)?.basicPay ?? 0, paid: new Decimal(ye?.sofar.get(e.id)?.thirteenthMonth ?? 0).plus(paymentOf(e) ?? 0) } : null,
      holidaysBefore: s.holidaysBefore,
      unusedLeaveDays: unusedLeave(s, e),
      hireDate: e.hire_date,
      settings: { nightDifferentialPercent: s.settings.night_differential_percent },
    };
  };
}

/**
 * The wage differential each regular gets on this cutoff (contribution-split
 * ticket 04): when a new minimum wage started inside the previous cutoff,
 * every unit that cutoff paid from that day on (full days, half days,
 * service incentive leave, paid holidays and approved overtime) at the difference between the
 * minimum and their rate. Worked out as that cutoff's payslip from the start
 * day, priced at the difference instead of the rate, so it follows gross
 * exactly. Only this cutoff gets it, so it's never added twice.
 */
function wageDifferentials<E extends PayrollEmployee>(s: PayrollSnapshot<E>) {
  const out = new Map<string, { amount: string; reason: string; kind: "wage_differential" }>();
  const p = s.previous;
  if (!p) return out;
  const version = s.minimumWages
    .filter((m) => m.effectiveDate > p.period.start && m.effectiveDate <= p.period.end)
    .sort((x, y) => (x.effectiveDate < y.effectiveDate ? -1 : 1))
    .at(-1);
  if (!version) return out;
  const from = version.effectiveDate;
  const minimum = peso(version.dailyRate);
  const fromStart = <T extends { work_date?: string }>(rows: T[]) => rows.filter((r) => !r.work_date || r.work_date >= from);
  const attendance = {
    days: new Map([...p.attendance.days].map(([id, rows]) => [id, fromStart(rows)])),
    bale: new Map(),
    overtime: new Map([...p.attendance.overtime].map(([id, rows]) => [id, fromStart(rows)])),
  };
  // The days before the start day: the previous cutoff's own lookback and its
  // days before the start, so an absence there blocks a regular holiday (PAY-17).
  const lookback = {
    holidays: [...(p.lookback?.holidays ?? []), ...p.holidays],
    days: new Map(
      s.employees.map((e) => [
        e.id,
        [...(p.lookback?.days.get(e.id) ?? []), ...(p.attendance.days.get(e.id) ?? []).filter((r) => r.work_date < from).map((r) => ({ work_date: r.work_date, status: r.status }))],
      ]),
    ),
  };
  // Fixed pay owes each day from the start day it counts (PAY-28), with that cutoff's maternity leave.
  const inputOf = inputsFor(
    { ...s, period: { start: from, end: p.period.end }, holidays: [...p.holidays, ...s.holidays], attendance, adjustments: [], contributions: { waitsFor: "" }, annualLeave: null, lookback, maternity: p.maternity ?? s.maternity },
    p.period,
  );
  for (const e of s.employees) {
    // Non-regulars may be paid below the minimum (PAY-24, owner 2026-12-16): the
    // type on the previous cutoff's saved payslip decides, else today's.
    if (e.archived_at || (p.types?.get(e.id) ?? e.employment_type) !== "regular") continue;
    const rates = s.rates.get(e.id) ?? [];
    const before = rateOn(from, rates)?.dailyRate;
    if (!before || !before.lessThan(minimum)) continue;
    const priced = computePayslip({
      ...inputOf(e),
      rates: rates.map((r) => ({ dailyRate: Decimal.max(minimum.minus(r.dailyRate), 0).toFixed(2), effectiveDate: r.effectiveDate })),
      // Priced only: just its gross is read, and the difference itself has no minimum check.
      minimumWage: null,
    });
    if (!priced.gross.greaterThan(0)) continue;
    const hours = priced.approvedOvertimeMinutes / 60;
    const what = [
      priced.paidDays.isZero() ? null : `${priced.paidDays.toString()} ${priced.paidDays.equals(1) ? "day" : "days"}`,
      hours ? `${hours} overtime ${hours === 1 ? "hour" : "hours"}` : null,
    ]
      .filter(Boolean)
      .join(" and ");
    out.set(e.id, {
      amount: priced.gross.toFixed(2),
      reason: `Minimum wage ${formatPeso(minimum)} from ${formatDayMonth(from)}: ${what} at ${formatPeso(minimum.minus(before))} more.`,
      kind: "wage_differential",
    });
  }
  return out;
}

/**
 * The 13th-month shortfall each employee gets on January's first cutoff
 * (PAY-8): last year's 13th month earned less what was paid, when it's more
 * than ₱0. An overpayment is kept. Untaxed here and out of contributions; it
 * counts toward this year's ₱90,000 (PAY-23).
 */
function shortfalls<E extends PayrollEmployee>(s: PayrollSnapshot<E>) {
  const out = new Map<string, { amount: string; reason: string; kind: "thirteenth_month_shortfall" }>();
  const t = s.thirteenthMonthTrueUp;
  for (const [id, r] of t?.byEmployee ?? []) {
    const short = thirteenthMonth([r.basicPay]).amount.minus(r.paid);
    if (short.greaterThan(0)) out.set(id, { amount: short.toFixed(2), reason: `13th month ${t!.year}: what was earned after December 24`, kind: "thirteenth_month_shortfall" });
  }
  return out;
}

// Paid in this cutoff (PAY-4): everyone not archived and not separated; a
// separated employee on their final cutoff, even with nothing entered (PAY-26),
// or with anything entered (a later adjustment); and, at month end, a
// separated employee paid on the month's first cutoff, whose payslip works out
// the month's contributions (Contributions only). Archived employees are out
// (the database refuses archiving anyone with unpaid entries), and so is
// anyone hired after the period end with nothing entered (PAY-19).
export function buildCutoffPayroll<E extends PayrollEmployee>(s: PayrollSnapshot<E>): CutoffPayroll<E> {
  const c = s.contributions;
  const differentials = wageDifferentials(s);
  const shortfall = shortfalls(s);
  const trueUpWaits = s.thirteenthMonthTrueUp?.waitsFor;
  const hasEntries = (id: string) =>
    s.attendance.days.has(id) || keptBale(s.attendance.bale.get(id) ?? []).length > 0 || s.adjustments.some((a) => a.employee_id === id) || differentials.has(id);
  const base = inputsFor(s);
  const inputOf = (e: E): PayslipInput => {
    const input = base(e);
    const added = [differentials.get(e.id), shortfall.get(e.id)].filter((a) => a !== undefined);
    return added.length ? { ...input, adjustments: [...(input.adjustments ?? []), ...added] } : input;
  };
  const payslipOf = (e: E) => {
    const p = computePayslip(inputOf(e));
    if (trueUpWaits) p.blockers.push(`Approve the cutoff ending ${trueUpWaits} first: the 13th-month shortfall needs it.`);
    return p;
  };
  // Paid there: a base above ₱0, or pay that a taxable deduction took out of the base.
  const paidOnFirst = (id: string) => {
    const t = "first" in c ? tookOnFirst(c.first?.took.get(id)) : null;
    return !!t && Decimal.max(t.gross, new Decimal(t.gross).minus(t.adjusted ?? 0)).greaterThan(0);
  };
  const rows = s.employees
    .filter((e) => !e.archived_at && (hiredBy({ hireDate: e.hire_date }, s.period.end) || hasEntries(e.id)) && (e.status !== "separated" || s.finalPay?.has(e.id) || hasEntries(e.id) || paidOnFirst(e.id)))
    .sort(byName)
    .map((e) => ({ employee: e, payslip: payslipOf(e) }));

  return { rows, source: "live", summary: summarize(rows, s.employees, s.period) };
}

// What the month's first cutoff took, for the month end. Final pay there that
// worked out the whole month leaves nothing for the month end (decision 21).
const tookOnFirst = (t: FirstTook | undefined) => (t && !t.wholeMonth ? t : null);

/** The register's order: last name, then first name. */
export const byName = (a: { last_name: string; first_name: string }, b: { last_name: string; first_name: string }) =>
  a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name);

/** The figures over a cutoff's payslips, saved or live. */
export function summarize<E extends { id: string }>(
  rows: { employee: E; payslip: Payslip }[],
  employees: PayrollEmployee[],
  period: { end: string },
) {
  const payslips = rows.map((r) => r.payslip);
  const fixed = new Set(rows.filter((r) => r.payslip.payBasis === "fixed").map((r) => r.employee.id));
  return {
    ...cutoffTotals(payslips),
    parts: deductionParts(payslips),
    payslipCount: rows.length,
    /** Ids of the employees whose attendance the cutoff needs entered. Fixed pay keeps none (PAY-28). */
    expectedToAttend: employees
      .filter((e) => !e.archived_at && expectedInCutoff({ status: e.status, hireDate: e.hire_date }, period) && !fixed.has(e.id))
      .map((e) => e.id),
    /** Payslips with a warning or an approval blocker. */
    needsALook: payslips.filter((p) => p.warnings.length || p.blockers.length).length,
    /** Employees whose payslip has an approval blocker. */
    blocked: rows.filter((r) => r.payslip.blockers.length).map((r) => r.employee),
    /** Contributions the month owes that weren't taken, to settle with an adjustment (contribution-split ticket 03). */
    notTaken: rows.flatMap((r) => (r.payslip.notTaken ? [{ employee: r.employee, notTaken: r.payslip.notTaken, maternityMonth: r.payslip.maternityMonth }] : [])),
  };
}
