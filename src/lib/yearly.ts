import Decimal from "decimal.js";
import { cutoffDays, type Holiday } from "./cutoffs";
import { fixedDayCount } from "./fixed-days";
import { peso, sum, type Money } from "./money";
import { monthlySalary, NON_TAXABLE_UNUSED_LEAVE_DAYS, type AdjustmentKind, type EarningKind } from "./payslip";
import type { PayBasis } from "./rates";

// Yearly figures built from the cutoffs (PAY-8). Pure. Leave balances come
// from the database's leave_balances, which also refuses leave past them.

// 13th-month pay: total basic pay earned in the calendar year ÷ 12, rounded
// half-up to the centavo (PD 851). Basic pay excludes holiday pay, overtime and
// premiums; it comes from the payslips saved when each cutoff was approved.
export function thirteenthMonth(basicPays: Decimal.Value[]): { basic: Money; amount: Money } {
  const basic = sum(basicPays);
  return { basic, amount: peso(basic.dividedBy(12)) };
}

// One employee's basic pay for each month, January to December, for the
// 13th-month payslip (PAY-8): null for a month with no approved payslip. The
// amount December pays is the year's 13th month less what final pay paid.
export function basicPayByMonth(payslips: { payMonth: string; basicPay: Decimal.Value; thirteenthMonth?: Decimal.Value }[]) {
  const months: (Money | null)[] = Array(12).fill(null);
  for (const p of payslips) {
    const i = Number(p.payMonth.slice(5, 7)) - 1;
    months[i] = peso((months[i] ?? new Decimal(0)).plus(p.basicPay));
  }
  const year = thirteenthMonth(payslips.map((p) => p.basicPay));
  const paidAtFinalPay = sum(payslips.map((p) => p.thirteenthMonth ?? 0));
  return { months, basic: year.basic, amount: peso(Decimal.max(year.amount.minus(paidAtFinalPay), 0)), paidAtFinalPay };
}

/**
 * What one employee is owed by December 24 (PAY-8): the year's basic pay on
 * approved payslips, plus December 16–31 estimated at full attendance (each
 * working day on the schedule that isn't a holiday, to the last day of work, at
 * the daily rate on December 1–15), ÷ 12, less any 13th month paid at final pay.
 * On fixed pay on December 16, the estimate is the fixed day count (PAY-28):
 * 13 for a full half, fewer for a leaver or maternity leave.
 */
export function thirteenthMonthOwed(o: {
  year: number;
  basicPays: Decimal.Value[];
  restDays: number[];
  holidays: Holiday[];
  dailyRate: Decimal.Value | null;
  separatedOn?: string | null;
  paidAtFinalPay?: Decimal.Value;
  payBasis?: PayBasis;
  hireDate?: string | null;
  maternity?: { start: string; end: string }[];
}) {
  const start = `${o.year}-12-16`;
  const end = o.separatedOn && o.separatedOn < `${o.year}-12-31` ? o.separatedOn : `${o.year}-12-31`;
  const days =
    end < start ? 0
    : o.payBasis === "fixed" ? fixedDayCount({ period: { start, end: `${o.year}-12-31` }, restDays: o.restDays, hireDate: o.hireDate ?? null, separatedOn: o.separatedOn ?? null, maternity: o.maternity })
    : cutoffDays(start, end, o.restDays, o.holidays).workingDays;
  const estimate = peso(new Decimal(o.dailyRate ?? 0).times(days));
  const basic = sum(o.basicPays);
  const amount = peso(Decimal.max(thirteenthMonth([basic, estimate]).amount.minus(o.paidAtFinalPay ?? 0), 0));
  return { basic, days, estimate, amount };
}

const NON_TAXABLE_BENEFITS_CAP = 90000;

/** One payslip's part: basic pay, other benefits, and a 13th month it paid at final pay. */
type BenefitsPart = { basicPay: Decimal.Value; otherBenefits?: Decimal.Value; thirteenthMonth?: Decimal.Value };

// The 13th month paid in the year plus other benefits (unused leave past 12
// days and a 13th-month shortfall included), and the part of it non-taxable
// (PAY-23). Paid is the 13th-month payment plus any paid at final pay; with no
// payment, the 13th month the year's basic pay gives.
function benefits(payslips: BenefitsPart[], payment: Decimal.Value | null = null) {
  const thirteenth = payment == null ? thirteenthMonth(payslips.map((p) => p.basicPay)).amount : sum([payment, ...payslips.map((p) => p.thirteenthMonth ?? 0)]);
  const total = thirteenth.plus(sum(payslips.map((p) => p.otherBenefits ?? 0)));
  return { thirteenth, total, nonTaxable: peso(Decimal.min(total, NON_TAXABLE_BENEFITS_CAP)) };
}

/**
 * The year's taxable pay (PAY-23): the taxable pay each payslip worked out
 * (only the taxable extras for a minimum wage earner, PAY-14) plus the part of
 * the 13th month and other benefits over the ₱90,000 TRAIN ceiling. `payment`
 * is the year's 13th-month payment: null when the year has none, so the 13th
 * month counts as earned. The year-end tax adjustment and the Certificate of
 * Compensation (BIR 2316) share it.
 */
export function yearTaxablePay(payslips: ({ taxablePay?: Decimal.Value | null } & BenefitsPart)[], payment: Decimal.Value | null = null): Money {
  const b = benefits(payslips, payment);
  return peso(sum(payslips.map((p) => p.taxablePay ?? 0)).plus(b.total.minus(b.nonTaxable)));
}

// The year's figures for an employee's Certificate of Compensation (BIR
// 2316). Pay earned (gross less late/undertime), adjustments and 13th-month pay are compensation; taxable
// compensation is yearTaxablePay. Tax withheld is the payslips' withholding
// tax (PAY-14). Payslips saved before it read back as ₱0 (fromSaved).

export function certificateFigures(
  payslips: {
    gross: Decimal.Value;
    adjustmentTotal: Decimal.Value;
    basicPay: Decimal.Value;
    sss: Decimal.Value;
    philhealth: Decimal.Value;
    pagibig: Decimal.Value;
    withholdingTax: Decimal.Value;
    taxablePay?: Decimal.Value | null;
    /** Unused service incentive leave paid out, and the daily rate it was paid at (PAY-9). */
    unusedLeaveDays?: number;
    dailyRate?: Decimal.Value | null;
    minimumWageEarner?: boolean;
    earnings?: Record<EarningKind, Decimal.Value> | null;
    adjustments?: { amount: Decimal.Value; kind: AdjustmentKind }[];
    lateUndertime?: Decimal.Value;
    otherBenefits?: Decimal.Value;
  }[],
  /** The year's 13th-month payment; null when the year has none (PAY-8). */
  payment: Decimal.Value | null = null,
) {
  // A minimum wage earner's exempt pay, in the 2316's own boxes (PAY-14, PAY-21;
  // RR 11-2018). Only their minimum wage payslips with earnings parts count;
  // the pay of ones saved without parts (v1 to v4) stays in "other" non-taxable pay.
  const mwe = payslips.filter((p) => p.minimumWageEarner && p.earnings);
  const part = (keys: EarningKind[]) => sum(mwe.flatMap((p) => keys.map((k) => p.earnings![k])));
  const exempt = {
    // Less those payslips' late/undertime, never paid, and contributions, which have their own box.
    minimumWage: peso(
      part(["fullDays", "halfDays", "paidLeave", "fixedDays"])
        .plus(sum(mwe.flatMap((p) => (p.adjustments ?? []).filter((a) => a.kind === "wage_differential" || a.kind === "basic_correction").map((a) => a.amount))))
        .minus(sum(mwe.flatMap((p) => [p.sss, p.philhealth, p.pagibig, p.lateUndertime ?? 0]))),
    ),
    // Holiday and rest-day premium both (Super Admin, 2026-11-22).
    holiday: part(["holidays", "premium"]),
    overtime: part(["overtime"]),
    nightDifferential: part(["nightDifferential", "regularNightDifferential"]),
  };
  // Late/undertime comes off after gross pay, so it isn't compensation paid. The
  // 13th month paid at final pay is in gross, but counts once, as 13th month (PAY-8).
  const gross = sum(payslips.map((p) => new Decimal(p.gross).minus(p.lateUndertime ?? 0).minus(p.earnings?.thirteenthMonth ?? 0)));
  const adjustments = sum(payslips.map((p) => p.adjustmentTotal));
  const contributions = sum(payslips.flatMap((p) => [p.sss, p.philhealth, p.pagibig]));
  // The 13th month paid in the year, as the tax counts it (PAY-23).
  const paid = benefits(payslips.map((p) => ({ ...p, thirteenthMonth: p.earnings?.thirteenthMonth })), payment);
  const thirteenth = paid.thirteenth;
  // Other benefits, unused leave past 12 days and a 13th-month shortfall, already in adjustments and gross.
  const otherBenefits = sum(payslips.map((p) => p.otherBenefits ?? 0));
  const nonTaxableThirteenth = paid.nonTaxable;
  // Up to 12 days of unused leave paid out a year is non-taxable (de minimis, RR 29-2025).
  const nonTaxableLeave = sum(
    payslips.map((p) => peso(new Decimal(p.dailyRate ?? 0).times(Math.min(p.unusedLeaveDays ?? 0, NON_TAXABLE_UNUSED_LEAVE_DAYS)))),
  );
  const taxable = yearTaxablePay(payslips.map((p) => ({ ...p, thirteenthMonth: p.earnings?.thirteenthMonth })), payment);
  return { gross, nonTaxableLeave, exempt, adjustments, contributions, thirteenth, otherBenefits, nonTaxableThirteenth, taxable, withheld: sum(payslips.map((p) => p.withholdingTax)) };
}

/**
 * The 2316's statutory minimum wage per day and per month (items 9 and 10,
 * PAY-21), by employee: the daily rate on their year's last minimum wage
 * payslip, which equals the minimum (PAY-24), and that × 313 ÷ 12 for the
 * month (PAY-4). Employees with no minimum wage payslip are left out.
 */
export function statutoryMinimumWages(rows: { employeeId: string; periodEnd: string; minimumWageEarner: boolean; dailyRate: Decimal.Value | null }[]) {
  const last = new Map<string, { periodEnd: string; perDay: Money }>();
  for (const r of rows) {
    if (!r.minimumWageEarner || r.dailyRate == null) continue;
    const seen = last.get(r.employeeId);
    if (!seen || r.periodEnd > seen.periodEnd) last.set(r.employeeId, { periodEnd: r.periodEnd, perDay: peso(r.dailyRate) });
  }
  return new Map([...last].map(([id, { perDay }]) => [id, { perDay, perMonth: monthlySalary(perDay) }]));
}
