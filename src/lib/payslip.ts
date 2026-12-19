import Decimal from "decimal.js";
import { dayResult, fieldRegular, isLeave, LEAVE_KINDS, paidMinutes, LEAVE_LINES, type AttendanceEntry, type LeaveDays, type WorkDay } from "./attendance";
import { addDays, type cutoffDays } from "./cutoffs";
import { formatLongDate, shiftMonth } from "./dates";
import { AGENCIES, contributionFor, fullMonthShare, tableOn, type Agency, type ContributionTable } from "./contributions";
import { dayRates, guideDayOf, holidayStatuses, PREMIUM, type GuideDay } from "./holiday-pay";
import { GOVERNMENT_LOAN_KINDS, type GovernmentLoanKind } from "./government-loans";
import { formatPeso, peso, percentsOf, sum, type Money } from "./money";
import { EMPLOYMENT_TYPE_LABEL, type EmploymentType, type SeparationReason } from "./labels";
import { rateOn, type PayBasis, type RateRow } from "./rates";
import { withholdingFor, withholdingOn, type WithholdingTable } from "./withholding";
import { thirteenthMonth, yearTaxablePay } from "./yearly";

// The payslip for one employee and one cutoff (PAY-12). Pure: no database.
//
//   Gross   = each paid day at that day's daily rate: days worked, half days
//             (x 0.5), service incentive leave days, and paid holidays; plus overtime pay,
//             night differential, unused leave paid out and, at final pay,
//             the 13th month
//   Hourly  = the daily rate on the cutoff's last day / work-day hours, to the centavo
//   Overtime pay = each approved overtime part's hours x hourly rate x DOLE's
//             overtime rate for the kind of the calendar date it falls on
//             (PAY-11); not basic pay, so not in 13th-month pay
//   Night differential = each part's night hours x hourly rate x that
//             overtime rate x the night differential percent (PAY-11); a
//             legacy record without times takes its date's night hours, up to
//             its approved overtime
//   Regular-hours night differential = a field day's night hours inside its
//             first 8 hours x hourly rate x each calendar date's day rate x
//             the night differential percent (D11)
//   Bale    = bale days x the daily rate on the cutoff's last day
//   SSS, PhilHealth, Pag-IBIG = a regular's share from each agency's
//             contribution table, split across the month's two cutoffs (see
//             splitContributions). SSS and Pag-IBIG are on the pay plus the
//             adjustments ticked Taxable, less late and undertime. The employer's share and EC are kept
//             too, off the payslip. In a month with maternity leave the base is
//             at least the usual monthly salary (daily rate × 313 ÷ 12), and maternity
//             pay can be taken from (PAY-27).
//   Late/UT = minutes x that day's hourly rate / 60 x the day's late rate
//             (PAY-13): 100% on an ordinary day, more on a premium day
//   Taxable = gross + wage differentials and basic corrections (PAY-8)
//             + other adjustments ticked Taxable - late/UT
//             - SSS - PhilHealth - Pag-IBIG (bale repays an advance, so it
//             doesn't lower tax). Unused leave, the 13th month and other
//             benefits stay out: the year-end adjustment taxes their part
//             over ₱90,000 (PAY-23)
//   Tax     = BIR withholding on taxable pay from the semi-monthly table, every
//             cutoff (PAY-14), for regulars only; none for a minimum wage
//             earner
//   Government loans = each active loan's part of its monthly amount, last,
//             up to what net pay can still cover (PAY-4, see takeLoans)
//   Net     = gross - bale - SSS - PhilHealth - Pag-IBIG - tax - late/UT
//             - government loans + adjustments (corrections carried in from an
//             earlier cutoff)
//
// Paid units are added up per daily rate and multiplied once, so with one rate
// in the cutoff gross is exactly rate x paid days, as on the Excel sheet. Each
// amount is then rounded half-up to the centavo, and totals are sums of the
// rounded lines, so the payslip always adds up.
//
// Paid holidays (PAY-17, contribution-split ticket 05): a regular holiday,
// Sundays included, turns into Holiday by itself once its date has passed, with
// nothing entered: one day at that day's rate, the same as marking it Holiday.
// Someone who works it is paid the day too (200%, plus DOLE's rest-day premium
// on a Sunday). A special non-working day is no work, no pay. Absent or
// service incentive leave entered on a holiday stays unpaid. Nothing is paid before the hire
// date, or after a separated employee's last day of work.
//
// Fixed pay (PAY-28): a regular paid a set number of days, `fixedDays`, at the
// daily rate on the period start, whatever they attend. Its one earnings part
// replaces days worked, half days, leave, holidays, premium, overtime and night
// differential, and no late or undertime is taken. It's basic pay (PAY-8) and
// pay for contributions and tax. Everything after gross works as on daily pay.

export type CutoffDay = ReturnType<typeof cutoffDays>["days"][number];

export type PayslipSettings = {
  /** PAY-11: night differential as a percent of the hour's own rate, 10 or more. */
  nightDifferentialPercent: Decimal.Value;
};

export type PayslipInput = {
  periodEnd: string;
  days: CutoffDay[];
  entries: AttendanceEntry[];
  rates: RateRow[];
  /**
   * A month's contributions are split between its two cutoffs (PAY-4,
   * contribution-split ticket 03), both using the tables in force on the
   * month's first day (`on`). The first cutoff gets the label of the second
   * cutoff, or null while there's none. The second cutoff gets its month's
   * first cutoff, or null when the month has none, with what that cutoff saved
   * for this employee (null when it didn't pay them). While that first cutoff
   * isn't approved, the month end gets its label: its contributions wait.
   */
  contributions:
    | { half: "first"; tables: ContributionTable[]; on: string; takenOn: string | null }
    | { half: "month_end"; tables: ContributionTable[]; on: string; first: { label: string; took: FirstTook | null } | null }
    | { waitsFor: string }
    // Final pay in a later month than the last day of work takes none (PAY-26, decision 21): the note says why.
    | { none: string };
  baleDays: Decimal.Value;
  withholdingTables: WithholdingTable[];
  /** Contractual and project-based pay has no contributions or withholding tax, and may be below the minimum wage (owner, 2026-12-16). */
  employmentType: EmploymentType;
  /**
   * Signed amounts: positive is paid, negative is deducted. A wage differential
   * (contribution-split ticket 04) and a basic correction count as taxable pay
   * and toward the month's contributions. Any other adjustment ticked `taxable`
   * counts toward tax and the SSS and Pag-IBIG base, never PhilHealth (PAY-4,
   * PAY-14). Other benefits and the 13th-month shortfall count toward neither.
   * `maternityPay` marks the maternity benefit advance and the salary
   * differential: a maternity month's contributions can come out of them.
   * The differential also counts in basic pay, for the 13th month (PAY-8).
   */
  adjustments?: { amount: Decimal.Value; reason: string; kind?: AdjustmentKind; taxable?: boolean; maternityPay?: "advance" | "differential" }[];
  /**
   * The minimum wage in force on the period end: a regular below it blocks
   * approval, and one at or below it is a minimum wage earner (PAY-14).
   */
  minimumWage?: Decimal.Value | null;
  /**
   * Approved overtime by the calendar date it falls on, priced by the kind of
   * that date, with its night minutes (PAY-11). A legacy record has no night:
   * it takes its date's night minutes, up to its approved overtime.
   */
  overtime: { date: string; minutes: number; night?: number }[];
  /** The day after the period end, to price overtime past midnight on the last day (PAY-11). */
  dayAfter?: CutoffDay;
  work: WorkDay;
  /** A separated employee's last day of work: no holiday pay after it (PAY-17). Null for everyone else. */
  separatedOn: string | null;
  /** Her maternity leave periods: no holiday pay inside one, since maternity pay covers it (PAY-27); one touching the pay month changes its contributions (PAY-4). */
  maternity?: { start: string; end: string }[];
  /** Holidays before this date have passed and are paid with nothing entered. */
  holidaysBefore: string;
  /** The days just before the period, with their kinds, for the holiday look-back; their entries are in `entries`. */
  daysBefore?: CutoffDay[];
  /** Unused service incentive leave paid out on this cutoff: December's second cutoff and final pay only (PAY-9). */
  unusedLeaveDays?: number;
  /** No holiday pay before this date: they weren't employed yet. */
  hireDate?: string | null;
  /**
   * The year-end tax adjustment (PAY-23): given to a regular on December's
   * second cutoff or their final pay. The year so far is summed from the pay
   * year's saved payslips before this cutoff; waitsFor names an earlier cutoff
   * that isn't approved yet.
   */
  yearEnd?: {
    taxablePay: Decimal.Value;
    withheld: Decimal.Value;
    basicPay: Decimal.Value;
    /** Other benefits saved before this cutoff, unused leave past 12 days included. */
    otherBenefits?: Decimal.Value;
    /** 13th month paid at an earlier final pay this year. */
    thirteenthMonth?: Decimal.Value;
    /** The year's 13th-month payment; null when the year has none (PAY-8). */
    payment?: Decimal.Value | null;
    annualTables: WithholdingTable[];
    waitsFor: string | null;
    /** From a previous employer this year: added to the year's pay and tax withheld. */
    previous?: { taxablePay: Decimal.Value; withheld: Decimal.Value } | null;
  } | null;
  /** Set on a separated employee's final cutoff: this payslip is their final pay (PAY-26). */
  finalPay?: FinalPay | null;
  /**
   * The government loans active in the pay month (PAY-4). The month end reads
   * what the first cutoff took for each from `contributions.first.took.loans`.
   * `monthsLeft` counts the months after the pay month: final pay takes them
   * for an SSS loan and notes them for a Pag-IBIG loan (PAY-26).
   */
  governmentLoans?: { id: string; kind: GovernmentLoanKind; monthly: Decimal.Value; monthsLeft?: number }[];
  /**
   * Final pay only (PAY-8): the pay year's saved basic pay before this cutoff,
   * and the 13th month already paid that year: at an earlier final pay or by
   * the 13th-month payment.
   */
  thirteenthMonth?: { basicPay: Decimal.Value; paid: Decimal.Value } | null;
  /** On fixed pay (PAY-28): the days paid at the daily rate on the period start. Null or omitted on daily pay. */
  fixedDays?: number | null;
  settings: PayslipSettings;
};

/** What a final payslip saves for its heading (PAY-26). */
export type FinalPay = { reason: SeparationReason; separatedOn: string };

// PAY-26: a reminder on the final pay of someone laid off or retired.
const SEPARATION_PAY_NOTICE: Partial<Record<SeparationReason, string>> = {
  laid_off: "Laid off: separation pay may be due. Enter it as an adjustment.",
  retired: "Retired: work out retirement pay below.",
};

export type EarningKind = "fullDays" | "halfDays" | "paidLeave" | "holidays" | "premium" | "overtime" | "nightDifferential" | "regularNightDifferential" | "unusedLeave" | "thirteenthMonth" | "fixedDays";

// PAY-20: no employee is ever paid a negative amount.
export const NET_BELOW_ZERO = "Net pay is below zero. Lower a deduction or the bale, or move part of it to a later cutoff.";

// BIR: converted unused leave of up to 12 days a year is a non-taxable de minimis benefit (RR 29-2025).
export const NON_TAXABLE_UNUSED_LEAVE_DAYS = 12;

// PAY-23: the 13th month and other benefits are non-taxable up to ₱90,000 a year.
const BENEFITS_CAP = 90000;

// PhilHealth is on the monthly basic salary, the fixed rate (Circular 2018-0001):
// for daily-paid staff on a six-day week the daily rate × 313 ÷ 12 (PAY-4,
// owner, 2026-12-14). Absences, premium and overtime don't change it. The
// maternity usual salary, the 2316, the alphalist and the certificate of
// employment use the same month.
export const WORK_DAYS_A_YEAR = 313;
export const monthlySalary = (dailyRate: Decimal.Value) => peso(new Decimal(dailyRate).times(WORK_DAYS_A_YEAR).dividedBy(12));
// Payslips saved before 2026-12-14 used the daily rate × 26: their working says so.
export const salaryWorking = (dailyRate: Money | null, base: Money) => (dailyRate && !dailyRate.isZero() && base.equals(dailyRate.times(26)) ? "26 days" : `${WORK_DAYS_A_YEAR} ÷ 12`);

// An other benefit (a bonus or the like) is never taxed on its cutoff: it counts toward the year's ₱90,000 (PAY-23).
// A basic correction is unpaid days worked (added) or overpaid days (deducted): it counts in basic pay (PAY-8).
// A 13th-month shortfall is added by the cutoff run on January's first cutoff (PAY-8), like a wage differential.
// Retirement pay (RA 7641) is never taxed and is in none of these: only net pay and non-taxable pay (PAY-26).
export type AdjustmentKind = "other" | "wage_differential" | "other_benefit" | "basic_correction" | "thirteenth_month_shortfall" | "retirement_pay";
type Adjustment = { amount: Money; reason: string; kind: AdjustmentKind; taxable: boolean };

/** What a month's first cutoff saved for one employee: the month end takes the rest. */
export type FirstTook = {
  /** Its SSS and Pag-IBIG base. */
  gross: Decimal.Value;
  /** The taxable adjustments inside `gross`: PhilHealth looks at the pay without them. */
  adjusted?: Decimal.Value;
  sss: Decimal.Value;
  pagibig: Decimal.Value;
  /** Final pay on the first cutoff already worked out the whole month (PAY-26, decision 21). */
  wholeMonth?: boolean;
  /** What it took for each government loan, by loan id, with the loan's kind (PAY-4). */
  loans?: Record<string, { kind: GovernmentLoanKind; amount: Decimal.Value }>;
};

/** One government loan's line on a payslip (PAY-4). `notTaken` is the month end's shortfall: dropped, never carried. */
export type GovernmentLoanLine = { id: string; kind: GovernmentLoanKind; amount: Money; notTaken: Money };

type Shares = Record<Agency, Money>;

// Adjustments ticked Taxable, signed. Basic corrections and wage differentials are already part of the pay.
const taxableAdjustments = (adjustments: Adjustment[]) => sum(adjustments.filter((a) => a.taxable && a.kind === "other").map((a) => a.amount));

/**
 * What the month end needs from the first cutoff's payslip (PAY-4). One saved
 * before v20 (2026-12-14) kept late and undertime in its base: `lateInBase`
 * takes them off, so the month's base is on pay less late (open question A4).
 */
export const tookOf = (p: Payslip, lateInBase = false): FirstTook => ({
  gross: (p.contributionBase ?? p.gross).minus(lateInBase ? p.lateUndertime : 0),
  adjusted: taxableAdjustments(p.adjustments),
  sss: p.sss,
  pagibig: p.pagibig,
  wholeMonth: p.contributionHalf === "month_end",
  loans: Object.fromEntries(p.governmentLoans.map((l) => [l.id, { kind: l.kind, amount: l.amount.toFixed(2) }])),
});

// Each day-paid leave kind's days: leaveDays (service incentive leave), sickLeaveDays, ...
export type Payslip = Record<LeaveDays, number> & {
  dailyRate: Money | null;
  /** The daily rate on the cutoff's last day / work-day hours; prices overtime. */
  hourlyRate: Money | null;
  /** Approved overtime minutes by the rate they were paid at (125 = 125%); v9 and before had one rate. */
  overtimeByRate: { percent: Decimal; minutes: number }[];
  overtimePay: Money;
  /** Night minutes paid (PAY-11), the percent used, and its pay; 0 before v10. */
  nightMinutes: number;
  nightDifferentialPercent: Decimal;
  nightDifferential: Money;
  /** A field day's night minutes inside its first 8 hours and their pay (D11); 0 before v16. */
  regularNightMinutes: number;
  regularNightDifferential: Money;
  /** True when the rate changed inside the cutoff; each day used its own rate. */
  rateChanged: boolean;
  daysWorked: number;
  halfDays: number;
  /** Unused service incentive leave paid out (December's second cutoff and final pay only); its pay is earnings.unusedLeave. */
  unusedLeaveDays: number;
  /** Other benefit adjustments plus unused leave pay past 12 days: taxed only in the year's ₱90,000 (PAY-23); 0 before v17. */
  otherBenefits: Money;
  holidays: { date: string; name: string }[];
  /** Days worked on a rest day or holiday that earned DOLE's premium. */
  premiumDays: number;
  paidDays: Decimal;
  gross: Money;
  /** The earnings parts, adding up exactly to gross; null on a payslip saved before them (v1 to v4). */
  earnings: Record<EarningKind, Money> | null;
  /** Gross less holiday pay and premiums: what 13th-month pay is based on (PAY-8). */
  basicPay: Money;
  baleDays: Decimal;
  bale: Money;
  sss: Money;
  philhealth: Money;
  pagibig: Money;
  employmentType: EmploymentType;
  /** Saved before v12 for a contractual or part-time employee, who then paid no contributions or tax. */
  notCovered: boolean;
  /** Saved before v21, when maternity leave allocation days paid ₱0 (PAY-27). */
  unpaidAllocation?: boolean;
  /** Which of the month's cutoffs this is, for contributions; null when none apply or saved before the split (v1 to v5). */
  contributionHalf: "first" | "month_end" | null;
  /** The pay the shares were looked up on: this cutoff's own on the first, the month's at month end. */
  contributionBase: Money | null;
  /** Month end: the monthly basic salary PhilHealth was looked up on (daily rate × 313 ÷ 12, × 26 before 2026-12-14); null before v9. */
  philhealthBase: Money | null;
  /** The employee shares that pay gives (what the month owes, at month end). */
  owes: Shares | null;
  /** Month end: what the first cutoff took. */
  firstTook: Shares | null;
  /** Month end: what the month owes that net pay couldn't cover. */
  notTaken: Shares | null;
  /** First cutoff: the second cutoff that takes PhilHealth and the rest. */
  contributionsTakenOn: string | null;
  /** Month end, live only: the first cutoff they wait for. */
  contributionsWaitFor: string | null;
  /** Month end, live only: the month has maternity leave, so what wasn't taken is never taken back (PAY-4). */
  maternityMonth: boolean;
  /** Said under the deductions, such as why the first cutoff took nothing. */
  notes: string[];
  /** The employer's shares and SSS EC: what's remitted on top, not on the payslip. */
  employer: Record<Agency, Money> & { ec: Money };
  lateMinutes: number;
  undertimeMinutes: number;
  lateUndertime: Money;
  /** What withholding tax is worked out on; null when none is (waits, exempt, or not covered before v12). */
  taxablePay: Money | null;
  /** At or below the minimum wage: no withholding tax (PAY-14); false before v10. */
  minimumWageEarner: boolean;
  /**
   * The year-end tax adjustment (PAY-23): the year's taxable pay, its tax and
   * what was withheld before, a previous employer's part included; null before v11.
   */
  yearEnd: { taxable: Money; due: Money; withheld: Money; previousWithheld: Money } | null;
  /** Negative on a year-end refund. */
  withholdingTax: Money;
  deductions: Money;
  adjustments: Adjustment[];
  adjustmentTotal: Money;
  net: Money;
  approvedOvertimeMinutes: number;
  /** Approval blockers: the cutoff can't be approved while any payslip has one. */
  blockers: string[];
  /** Shown for review; the payroll can still be paid. */
  warnings: string[];
  /** Final pay (PAY-26): the separation reason and last day of work; null on any other payslip and before v14. */
  finalPay: FinalPay | null;
  /** Each government loan this cutoff took, in deductions (PAY-4); none before v19. */
  governmentLoans: GovernmentLoanLine[];
  /** Fixed pay or daily pay (PAY-28); daily before v24. */
  payBasis: PayBasis;
  /** On fixed pay, the days paid; their pay is earnings.fixedDays. 0 on daily pay. */
  fixedDays: number;
};

/**
 * Contributions only (PAY-4): a month-end payslip for someone paid on the
 * month's first cutoff and nothing on this one, such as a leaver. ₱0 gross,
 * nothing taken, but it saves the month's employer share, EC and what wasn't
 * taken. Read from fields every payslip saves since v6, so no version bump.
 */
export const contributionsOnly = (p: Payslip) =>
  p.contributionHalf === "month_end" && p.gross.isZero() && !!p.contributionBase?.greaterThan(0) && p.deductions.isZero() && !p.adjustments.length;

/** The register and payout list list people paid: a Contributions only payslip stays out (PAY-4). */
export const paidOnly = <T extends { payslip: Payslip }>(docs: T[]) => docs.filter((d) => !contributionsOnly(d.payslip));

export function computePayslip(input: PayslipInput): Payslip {
  // On fixed pay attendance and overtime aren't read (PAY-28).
  const fixedDays = input.fixedDays ?? null;
  const days = fixedDays === null ? input.days : [];
  const entries = fixedDays === null ? input.entries : [];
  const overtime = fixedDays === null ? input.overtime : [];
  const warnings: string[] = [];
  const blockers: string[] = [];
  const noRate = new Set<string>();
  const rateFor = (date: string) => {
    const r = rateOn(date, input.rates);
    if (!r) noRate.add(date);
    return r?.dailyRate ?? new Decimal(0);
  };

  const byDate = new Map(entries.map((e) => [e.date, e]));
  // Paid units and short minutes, added up per daily rate; the units also per earnings part.
  const units = new Map<string, Decimal>();
  const holidayUnits = new Map<string, Decimal>();
  const premiumUnits = new Map<string, Decimal>();
  let premiumDays = 0;
  const dayUnits = { fullDays: new Map<string, Decimal>(), halfDays: new Map<string, Decimal>(), paidLeave: new Map<string, Decimal>() };
  // Late and undertime minutes x the day's late share, per daily rate (PAY-13).
  const shortMinutes = new Map<string, Decimal>();
  // The same minutes at 100%, taken out of basic pay (PAY-8).
  const shortPlain = new Map<string, Decimal>();
  const kinds = new Map<string, GuideDay>([...input.days, ...(input.dayAfter ? [input.dayAfter] : [])].map((d) => [d.date, guideDayOf(d)]));
  const kindOf = (date: string) => kinds.get(date) ?? "ordinary";
  const nightByDate = new Map<string, number>();
  // Field days' night minutes inside regular hours, x each date's day rate (D11).
  let regularNightMinutes = 0;
  let regularNightUnits = new Decimal(0);
  const addTo = (m: Map<string, Decimal>, rate: Decimal, n: Decimal.Value) => {
    const k = rate.toString();
    m.set(k, (m.get(k) ?? new Decimal(0)).plus(n));
  };
  const addUnits = (rate: Decimal, n: number) => addTo(units, rate, n);
  const workHours = new Decimal(paidMinutes(input.work)).dividedBy(60);
  let daysWorked = 0;
  let halfDays = 0;
  // Each leave kind's days (leaveDays is service incentive leave), ₱0 kinds included.
  const leaveDays = Object.fromEntries(LEAVE_LINES.map((k) => [k.days, 0])) as Record<LeaveDays, number>;
  let lateMinutes = 0;
  let undertimeMinutes = 0;
  const holidays: { date: string; name: string }[] = [];

  const holidayOf = holidayStatuses({ days, daysBefore: input.daysBefore, entries: byDate, hireDate: input.hireDate ?? null, separatedOn: input.separatedOn, paidBefore: input.holidaysBefore, maternity: input.maternity });
  for (const day of days) {
    const entry = byDate.get(day.date);
    if (entry) {
      const r = dayResult(entry, input.work);
      const rate = r.paidDays || r.leaveDays ? rateFor(day.date) : new Decimal(0);
      if (entry.status === "present") daysWorked++;
      if (entry.status === "half_day") halfDays++;
      if (isLeave(entry.status)) leaveDays[LEAVE_KINDS[entry.status].days]++;
      if (r.paidDays || r.leaveDays) {
        addUnits(rate, r.paidDays + r.leaveDays);
        addTo(dayUnits[entry.status === "half_day" ? "halfDays" : r.leaveDays ? "paidLeave" : "fullDays"], rate, r.paidDays + r.leaveDays);
      }
      lateMinutes += r.lateMinutes;
      undertimeMinutes += r.undertimeMinutes;
      const short = r.lateMinutes + r.undertimeMinutes;
      if (short) {
        addTo(shortMinutes, rate, new Decimal(short).times(dayRates(kindOf(day.date)).late).toNumber());
        addTo(shortPlain, rate, short);
      }
      if (r.nightMinutes) nightByDate.set(day.date, r.nightMinutes);
    }
    const field = entry ? fieldRegular(entry, input.work) : null;
    let earnedPremium = false;
    if (field) {
      const next = addDays(day.date, 1);
      for (const [date, part] of [[day.date, field.own], [next, field.next]] as const) {
        regularNightMinutes += part.night;
        regularNightUnits = regularNightUnits.plus(dayRates(kindOf(date)).work.times(part.night));
      }
      // Regular minutes past midnight add the next date's premium, its holiday pay's share included (D12).
      const extra = dayRates(kindOf(next)).work.minus(1).times(field.next.minutes).dividedBy(paidMinutes(input.work));
      if (extra.greaterThan(0)) {
        const rate = rateFor(day.date);
        addTo(units, rate, extra);
        addTo(premiumUnits, rate, extra);
        earnedPremium = true;
      }
    }
    const h = day.holiday;
    const worked = entry?.status === "present" || entry?.status === "half_day";
    const off = day.kind === "holiday" ? h!.kind : null;
    if (worked && (off || day.rest)) {
      const pct =
        off === "regular" ? PREMIUM[day.rest ? "regular_rest" : "regular"]
        : off ? PREMIUM[day.rest ? "special_non_working_rest" : "special_non_working"]
        : PREMIUM.rest;
      if (pct) {
        const rate = rateFor(day.date);
        // A field day's own date takes its premium only for the minutes on it (D12).
        const n = new Decimal(entry.status === "half_day" ? 0.5 : 1).minus(new Decimal(field?.next.minutes ?? 0).dividedBy(paidMinutes(input.work))).times(pct);
        addTo(units, rate, n);
        addTo(premiumUnits, rate, n);
        earnedPremium = true;
      }
    }
    if (earnedPremium) premiumDays++;
    // Only a regular holiday pays without work, once; a special non-working
    // day is no work, no pay, and a worked one is paid by its premium.
    const holidayStatus = holidayOf.get(day.date);
    if (holidayStatus === "paid" || holidayStatus === "automatic") {
      holidays.push({ date: day.date, name: h!.name });
      const rate = rateFor(day.date);
      addUnits(rate, 1);
      addTo(holidayUnits, rate, 1);
    }
  }
  // Fixed days at the rate on the period start (PAY-28). A rate starts on a
  // cutoff's first day (PAY-2), so one rate covers them.
  const fixedUnits = new Map<string, Decimal>();
  if (fixedDays !== null && fixedDays > 0) {
    const rate = rateFor(input.days[0]?.date ?? input.periodEnd);
    addUnits(rate, fixedDays);
    addTo(fixedUnits, rate, fixedDays);
  }

  const dailyRate = rateOn(input.periodEnd, input.rates)?.dailyRate ?? null;
  const ratesUsed = new Set(
    days.filter((d) => byDate.has(d.date)).map((d) => rateOn(d.date, input.rates)?.dailyRate.toString() ?? "none"),
  );
  if (noRate.size) {
    blockers.push(`No daily rate applies on ${[...noRate].sort().join(", ")}; those days are paid ₱0. Set a rate first.`);
  }
  const regular = input.employmentType === "regular";
  if (regular && input.minimumWage != null && dailyRate?.lessThan(input.minimumWage)) {
    blockers.push(`Their ${formatPeso(dailyRate)} daily rate is below the ${formatPeso(peso(input.minimumWage))} minimum wage. Raise it first.`);
  }

  const hourlyRate = dailyRate && workHours.greaterThan(0) ? peso(dailyRate.dividedBy(workHours)) : null;
  // Overtime and its night hours at the kind of each date's overtime rate (PAY-11).
  const approvedOvertimeMinutes = overtime.reduce((t, o) => t + o.minutes, 0);
  const byRate = new Map<string, number>();
  let otUnits = new Decimal(0);
  let nightUnits = new Decimal(0);
  let nightMinutes = 0;
  const legacyByDate = new Map<string, number>();
  const addNight = (share: Decimal, night: number) => {
    nightMinutes += night;
    nightUnits = nightUnits.plus(share.times(night));
  };
  for (const o of overtime) {
    const share = dayRates(kindOf(o.date)).overtime;
    byRate.set(share.toString(), (byRate.get(share.toString()) ?? 0) + o.minutes);
    otUnits = otUnits.plus(share.times(o.minutes));
    if (o.night === undefined) legacyByDate.set(o.date, (legacyByDate.get(o.date) ?? 0) + o.minutes);
    else addNight(share, o.night);
  }
  for (const [date, minutes] of legacyByDate) addNight(dayRates(kindOf(date)).overtime, Math.min(nightByDate.get(date) ?? 0, minutes));
  const overtimeByRate = [...byRate].map(([share, minutes]) => ({ percent: new Decimal(share).times(100), minutes })).sort((a, b) => a.percent.comparedTo(b.percent));
  const nightPercent = new Decimal(input.settings.nightDifferentialPercent);
  const overtimePay = hourlyRate ? peso(hourlyRate.times(otUnits).dividedBy(60)) : peso(0);
  const nightDifferential = hourlyRate ? peso(hourlyRate.times(nightUnits).dividedBy(60).times(nightPercent).dividedBy(100)) : peso(0);
  const regularNightDifferential = hourlyRate ? peso(hourlyRate.times(regularNightUnits).dividedBy(60).times(nightPercent).dividedBy(100)) : peso(0);
  if (approvedOvertimeMinutes && !hourlyRate) warnings.push("Approved overtime can't be priced: no daily rate on the cutoff's last day.");
  // Unused service incentive leave, at the daily rate on the period end (PAY-9). Part of
  // gross, but not of basic pay or the pay contributions are based on. Up to 12
  // days of it aren't taxed; the rest counts toward the year's ₱90,000 (PAY-23).
  const unusedLeaveDays = input.unusedLeaveDays ?? 0;
  const unusedLeavePay = peso((dailyRate ?? new Decimal(0)).times(unusedLeaveDays));
  if (unusedLeaveDays && !dailyRate) warnings.push("Unused leave can't be priced: no daily rate on the cutoff's last day.");
  const leavePastDeMinimis = peso((dailyRate ?? new Decimal(0)).times(Math.max(unusedLeaveDays - NON_TAXABLE_UNUSED_LEAVE_DAYS, 0)));
  // Unpaid days worked, overpaid days and wage differentials are basic pay paid
  // late or taken back (PAY-8, PD 851): they're pay like the days they correct,
  // so they count in basic pay, contributions and taxable pay, with a minimum
  // wage earner's exemption.
  const inBasic = (kind?: AdjustmentKind) => kind === "wage_differential" || kind === "basic_correction";
  // Never taxed on its cutoff: counted toward the year's ₱90,000 (PAY-23).
  const benefit = (kind?: AdjustmentKind) => kind === "other_benefit" || kind === "thirteenth_month_shortfall";
  const adjustments: Adjustment[] = (input.adjustments ?? []).map((a) => ({
    amount: peso(a.amount),
    reason: a.reason,
    kind: a.kind ?? "other",
    taxable: inBasic(a.kind) || (!benefit(a.kind) && Boolean(a.taxable)),
  }));
  // Each daily rate's hourly rate to the centavo, as overtime uses, then x minutes / 60.
  const priceMinutes = (m: Map<string, Decimal>) =>
    workHours.greaterThan(0) ? sum([...m].map(([rate, n]) => peso(peso(new Decimal(rate).dividedBy(workHours)).times(n).dividedBy(60)))) : peso(0);
  // Basic pay prices the non-holiday units the same way as gross, so they differ by holiday and premium pay.
  // It's pay earned, so late and undertime come out at 100% on every kind of day (PAY-8, from v22).
  // The maternity salary differential is basic salary for the 13th month (PAY-8, DOLE handbook), still untaxed.
  const daysBasic = sum([...units].map(([rate, n]) => peso(new Decimal(rate).times(n.minus(holidayUnits.get(rate) ?? 0).minus(premiumUnits.get(rate) ?? 0)))));
  const basicPay = sum([
    Decimal.max(daysBasic.minus(priceMinutes(shortPlain)), 0),
    ...adjustments.filter((a) => inBasic(a.kind)).map((a) => a.amount),
    ...(input.adjustments ?? []).filter((a) => a.maternityPay === "differential").map((a) => peso(a.amount)),
  ]);
  // The 13th month at final pay (PAY-8): the year's basic pay with this
  // payslip's ÷ 12, less what an earlier final pay paid. Part of gross, but not
  // of basic pay, contributions or taxable pay: the year-end adjustment taxes
  // its excess over ₱90,000 from the year's basic pay.
  const t = input.thirteenthMonth;
  const thirteenthMonthPay = t ? peso(Decimal.max(thirteenthMonth([t.basicPay, basicPay]).amount.minus(t.paid), 0)) : peso(0);
  const gross = sum([...[...units].map(([rate, n]) => peso(new Decimal(rate).times(n))), overtimePay, nightDifferential, regularNightDifferential, unusedLeavePay, thirteenthMonthPay]);
  // The parts add up exactly to gross: rates are whole centavos, so only the
  // half days need rounding, and gross rounds that same amount the same way.
  const priced = (m: Map<string, Decimal>) => sum([...m].map(([rate, n]) => peso(new Decimal(rate).times(n))));
  const earnings: Record<EarningKind, Money> = {
    fullDays: priced(dayUnits.fullDays),
    halfDays: priced(dayUnits.halfDays),
    paidLeave: priced(dayUnits.paidLeave),
    holidays: priced(holidayUnits),
    premium: priced(premiumUnits),
    overtime: overtimePay,
    nightDifferential,
    regularNightDifferential,
    unusedLeave: unusedLeavePay,
    thirteenthMonth: thirteenthMonthPay,
    fixedDays: priced(fixedUnits),
  };
  const baleDays = new Decimal(input.baleDays);
  const bale = peso((dailyRate ?? new Decimal(0)).times(baleDays));
  if (baleDays.greaterThan(0) && !dailyRate) warnings.push("The cash advance can't be priced: no daily rate on the cutoff's last day.");

  const late = priceMinutes(shortMinutes);
  const adjustmentTotal = sum(adjustments.map((a) => a.amount));
  const otherBenefits = sum([leavePastDeMinimis, ...adjustments.filter((a) => benefit(a.kind)).map((a) => a.amount)]);
  if (otherBenefits.greaterThan(BENEFITS_CAP)) warnings.push("Other benefits on this payslip pass ₱90,000. The part over it is taxed in the year-end tax adjustment.");
  // A cutoff after a leaver's final pay has no year-end adjustment (PAY-26), so an other benefit on it is never taxed.
  const afterFinalPay = input.separatedOn != null && !input.finalPay && input.periodEnd >= input.separatedOn;
  if (afterFinalPay && adjustments.some((a) => a.kind === "other_benefit"))
    warnings.push("Paid after final pay, so no year-end tax adjustment taxes this other benefit. Ask the bookkeeper about its tax.");
  // The cutoff's pay: gross plus wage differentials and basic corrections.
  const pay = sum([gross.minus(unusedLeavePay).minus(thirteenthMonthPay), ...adjustments.filter((a) => inBasic(a.kind)).map((a) => a.amount)]);
  const taxedAdjustments = taxableAdjustments(adjustments);
  // At month end of a month with any maternity leave day: the maternity pay on this payslip. Otherwise null (PAY-4).
  const c = input.contributions;
  const maternityPay =
    "half" in c && c.half === "month_end" && input.maternity?.some((m) => m.start.slice(0, 7) <= c.on.slice(0, 7) && c.on.slice(0, 7) <= m.end.slice(0, 7))
      ? sum((input.adjustments ?? []).filter((a) => a.maternityPay).map((a) => peso(a.amount)))
      : null;
  const zero = peso(0);
  const none = shares(() => 0);
  // Contractual and project-based: no contributions or tax (PAY-4, PAY-14; owner, 2026-12-16).
  const split = regular
    ? splitContributions(c, pay, taxedAdjustments, late, warnings, dailyRate, maternityPay, running(input))
    : { half: null, base: null, philhealthBase: null, owes: null, firstTook: null, notTaken: null, takenOn: null, waitsFor: null, notes: [], taken: none, employer: { ...none, ec: zero } };
  const sss = split?.taken.sss ?? zero;
  const philhealth = split?.taken.philhealth ?? zero;
  const pagibig = split?.taken.pagibig ?? zero;
  let taxablePay: Money | null = null;
  let withholdingTax = peso(0);
  // At or below the minimum wage, basic, holiday, overtime and night
  // differential pay are exempt (PAY-14, RA 9504).
  const minimumWageEarner = regular && input.minimumWage != null && dailyRate != null && dailyRate.lessThanOrEqualTo(input.minimumWage);
  // Tax is on pay less contributions, so it waits with them (PAY-14).
  if (regular && !split.waitsFor) {
    taxablePay = minimumWageEarner
      ? // RR 11-2018 2.78.1(B)(13): only pay outside the exemption is taxed, with nothing off it.
        peso(Decimal.max(taxedAdjustments, 0))
      : peso(Decimal.max(pay.plus(taxedAdjustments).minus(late).minus(sss).minus(philhealth).minus(pagibig), 0));
    const table = withholdingOn(input.periodEnd, input.withholdingTables);
    if (table) withholdingTax = withholdingFor(table, taxablePay);
    else warnings.push("No withholding table covers this cutoff, so withholding tax is ₱0. Add one under Deductions.");
  }
  // The year-end adjustment replaces this cutoff's tax with what the year
  // still owes, or refunds what was withheld over it (PAY-23).
  let yearEnd: Payslip["yearEnd"] = null;
  const ye = input.yearEnd;
  if (ye && !split.waitsFor) {
    if (ye.waitsFor) blockers.push(`Approve the cutoff ending ${ye.waitsFor} first: the year-end tax adjustment needs it.`);
    const table = withholdingOn(input.periodEnd, ye.annualTables);
    if (table) {
      const before = ye.previous ?? { taxablePay: 0, withheld: 0 };
      const taxable = yearTaxablePay([
        { taxablePay: ye.taxablePay, basicPay: ye.basicPay, otherBenefits: ye.otherBenefits, thirteenthMonth: ye.thirteenthMonth },
        { taxablePay, basicPay, otherBenefits, thirteenthMonth: thirteenthMonthPay },
        { taxablePay: before.taxablePay, basicPay: 0 },
      ], ye.payment ?? null);
      yearEnd = { taxable, due: withholdingFor(table, taxable), withheld: peso(new Decimal(ye.withheld).plus(before.withheld)), previousWithheld: peso(before.withheld) };
      // A non-regular's is only ever a refund: their pay is never taxed (owner, 2026-12-16).
      withholdingTax = peso(regular ? yearEnd.due.minus(yearEnd.withheld) : Decimal.min(yearEnd.due.minus(yearEnd.withheld), 0));
    } else warnings.push("No annual tax table covers this cutoff, so the year-end tax adjustment wasn't made. Add one under Deductions.");
  }
  const beforeLoans = sum([bale, sss, philhealth, pagibig, withholdingTax, late]);
  const governmentLoans = takeLoans(input, peso(gross.minus(beforeLoans).plus(adjustmentTotal)), split.notes, warnings);
  const deductions = sum([beforeLoans, ...governmentLoans.map((l) => l.amount)]);
  const net = peso(gross.minus(deductions).plus(adjustmentTotal));
  if (net.isNegative()) blockers.push(NET_BELOW_ZERO);
  const finalPay = input.finalPay ?? null;
  // Final pay takes an SSS loan's whole balance as far as net pay covers, and
  // the employer reports the rest to SSS by the end of the next month (SSS
  // Circular 2025-004, open question A6). Pag-IBIG bills its own rest (PAY-26).
  // A warning: reporting is the admin's job; the PDF's loan line shows what wasn't taken.
  const sssLeft = finalPay ? sum(governmentLoans.filter((l) => wholeBalance(l.kind)).map((l) => l.notTaken)) : peso(0);
  const loansLeft = finalPay
    ? (input.governmentLoans ?? []).filter((l) => (l.monthsLeft ?? 0) > 0 && !(wholeBalance(l.kind) && governmentLoans.some((g) => g.id === l.id)))
    : [];
  if (sssLeft.greaterThan(0))
    warnings.push(`Final pay couldn't take ${formatPeso(sssLeft)} of the SSS loan balance. Report the rest to SSS by ${formatLongDate(addDays(`${shiftMonth(finalPay!.separatedOn.slice(0, 7), 2)}-01`, -1))}.`);
  const notes: string[] = [...split.notes];
  if (loansLeft.length)
    notes.push(`The agency bills the rest of each government loan to them: ${loansLeft.map((l) => `${GOVERNMENT_LOAN_KINDS[l.kind].label}, ${l.monthsLeft} month${l.monthsLeft === 1 ? "" : "s"} left`).join("; ")}.`);
  const separationPay = finalPay && SEPARATION_PAY_NOTICE[finalPay.reason];
  if (separationPay) warnings.push(separationPay);

  return {
    dailyRate,
    hourlyRate,
    overtimeByRate,
    overtimePay,
    nightMinutes,
    nightDifferentialPercent: nightPercent,
    nightDifferential,
    regularNightMinutes,
    regularNightDifferential,
    rateChanged: ratesUsed.size > 1,
    daysWorked,
    halfDays,
    ...leaveDays,
    unusedLeaveDays,
    otherBenefits,
    holidays,
    premiumDays,
    paidDays: LEAVE_LINES.filter((k) => k.paid).reduce((n, k) => n.plus(leaveDays[k.days]), new Decimal(daysWorked).plus(new Decimal(halfDays).times(0.5))).plus(holidays.length).plus(fixedDays ?? 0),
    gross,
    earnings,
    basicPay,
    baleDays,
    bale,
    sss,
    philhealth,
    pagibig,
    employmentType: input.employmentType,
    notCovered: !regular,
    contributionHalf: split?.half ?? null,
    contributionBase: split?.base ?? null,
    philhealthBase: split.philhealthBase,
    owes: split?.owes ?? null,
    firstTook: split?.firstTook ?? null,
    notTaken: split?.notTaken ?? null,
    contributionsTakenOn: split?.takenOn ?? null,
    contributionsWaitFor: split?.waitsFor ?? null,
    maternityMonth: maternityPay !== null,
    notes,
    employer: split?.employer ?? { sss: zero, philhealth: zero, pagibig: zero, ec: zero },
    lateMinutes,
    undertimeMinutes,
    lateUndertime: late,
    taxablePay,
    minimumWageEarner,
    yearEnd,
    withholdingTax,
    deductions,
    adjustments,
    adjustmentTotal,
    net,
    approvedOvertimeMinutes,
    blockers,
    warnings,
    finalPay,
    governmentLoans,
    payBasis: fixedDays === null ? "daily" : "fixed",
    fixedDays: fixedDays ?? 0,
  };
}

// Government loans (PAY-4): the first cutoff takes half of each monthly amount,
// rounded down to the centavo so an odd centavo lands on the month end; the
// month end takes the rest, all of it when the first cutoff took none. They
// come last and take only what net pay still covers, in order. A first-cutoff
// shortfall moves to the month end by itself; a month-end one is not taken and
// dropped. Never an approval blocker. They wait with contributions. Final pay
// adds an SSS loan's months left, and its shortfall is reported to SSS instead.
const wholeBalance = (kind: GovernmentLoanKind) => GOVERNMENT_LOAN_KINDS[kind].agency === "sss";

// An Open cutoff up to its last day (holidaysBefore is today only while Open):
// its pay is only so far, so a month-end shortfall is a note, not a warning or not taken (PAY-4).
const running = (input: PayslipInput) => input.holidaysBefore <= input.periodEnd;
const SO_FAR = "It's checked again once the cutoff ends or is sent for review.";

function takeLoans(input: PayslipInput, room: Money, notes: string[], warnings: string[]): GovernmentLoanLine[] {
  const c = input.contributions;
  // Final pay in a later month than the last day of work has no contributions
  // but still takes SSS loans' whole balance, from the pay month (open question A6).
  const later = "none" in c && !!input.finalPay;
  if ((!("half" in c) && !later) || !input.governmentLoans?.length) return [];
  const half = "half" in c ? c.half : "month_end";
  const took = "half" in c && c.half === "month_end" ? c.first?.took?.loans : undefined;
  // What the first cutoff took of loans archived since, by kind. A new loan of
  // that kind this month replaces them, so it takes its monthly amount less
  // that, which counts once: each new loan draws on what's left, in order, up to
  // its own amount. Then the month pays the billed amount once.
  const active = new Set(input.governmentLoans.map((l) => l.id));
  const archived = new Map<GovernmentLoanKind, Money>();
  for (const [id, t] of Object.entries(took ?? {})) if (!active.has(id)) archived.set(t.kind, peso((archived.get(t.kind) ?? peso(0)).plus(t.amount)));
  const tookFor = (l: { id: string; kind: GovernmentLoanKind }, monthly: Money) => {
    const own = took?.[l.id];
    if (own) return peso(own.amount);
    const used = Decimal.min(archived.get(l.kind) ?? 0, monthly);
    archived.set(l.kind, peso((archived.get(l.kind) ?? peso(0)).minus(used)));
    return peso(used);
  };
  let left = Decimal.max(room, 0);
  const lines = input.governmentLoans.filter((l) => !later || wholeBalance(l.kind)).map((l) => {
    const monthly = peso(l.monthly);
    const balance = input.finalPay && wholeBalance(l.kind) ? monthly.times(l.monthsLeft ?? 0) : 0;
    const due = half === "first" ? monthly.dividedBy(2).toDecimalPlaces(2, Decimal.ROUND_DOWN) : peso(monthly.minus(tookFor(l, monthly)).plus(balance));
    const amount = peso(Decimal.min(due, left));
    left = left.minus(amount);
    const short = peso(due.minus(amount));
    if (half === "first" && short.greaterThan(0)) notes.push(`${formatPeso(short)} of the ${GOVERNMENT_LOAN_KINDS[l.kind].label} couldn't be taken, so it comes off the second cutoff.`);
    return { id: l.id, kind: l.kind, amount, notTaken: half === "first" ? peso(0) : short };
  });
  const notTaken = sum(lines.filter((l) => !(input.finalPay && wholeBalance(l.kind))).map((l) => l.notTaken));
  if (running(input)) {
    if (notTaken.greaterThan(0)) notes.push(`Pay so far doesn't cover ${formatPeso(notTaken)} of government loans yet. ${SO_FAR}`);
    return lines.map((l) => ({ ...l, notTaken: peso(0) }));
  }
  if (notTaken.greaterThan(0)) warnings.push(`${formatPeso(notTaken)} of government loans couldn't be taken without net pay going below ₱0. It isn't carried to a later cutoff: the agency bills it again.`);
  return lines;
}


const shares = (f: (a: Agency) => Decimal.Value): Shares => ({ sss: peso(f("sss")), philhealth: peso(f("philhealth")), pagibig: peso(f("pagibig")) });

// An employee's SSS, PhilHealth and Pag-IBIG for this cutoff (PAY-4,
// contribution-split ticket 03):
//   First cutoff: Pag-IBIG in full (the table's fixed top share, ₱200) and
//     half of the SSS its own pay would owe for a month. Its own pay is never
//     more than the month's, so it can't take more than the month owes.
//   Month end: PhilHealth in full when the month has pay and, for SSS and
//     Pag-IBIG on the month's base (both cutoffs), what the month owes less what
//     the first cutoff took. A Pag-IBIG share under ₱200 gives the difference
//     back. The employer's shares and EC are the whole month's.
// The SSS and Pag-IBIG base is the pay plus adjustments ticked Taxable, less
// late and undertime (RA 11199 Sec. 8(f), open question A4, owner 2026-12-14).
// Contributions come before cash advances and tax, and never take more than
// gross less late: what doesn't fit on the first cutoff moves to the month end
// by itself; what doesn't fit at month end is reported as not taken.
// A maternity month (`maternityPay` not null; DOLE DA 01 s. 2019, PhilHealth
// FAQ on PC 2020-0005): at month end SSS and Pag-IBIG are on the higher of the
// month's base and the usual monthly salary (daily rate × 313 ÷ 12), PhilHealth is
// owed even with no pay, and maternity pay adds room.
function splitContributions(c: PayslipInput["contributions"], pay: Money, adjusted: Money, late: Money, warnings: string[], dailyRate: Money | null, maternityPay: Money | null, soFar: boolean) {
  const zero = peso(0);
  const none = shares(() => 0);
  if ("waitsFor" in c) {
    warnings.push(`Contributions and withholding tax wait for ${c.waitsFor}: SSS, PhilHealth, Pag-IBIG, tax and government loans are worked out once it's approved.`);
    return { half: "month_end" as const, base: null, philhealthBase: null, owes: null, firstTook: null, notTaken: null, takenOn: null, waitsFor: c.waitsFor, notes: [], taken: none, employer: { ...none, ec: zero } };
  }
  if ("none" in c) {
    return { half: "month_end" as const, base: zero, philhealthBase: null, owes: none, firstTook: null, notTaken: null, takenOn: null, waitsFor: null, notes: [c.none], taken: none, employer: { ...none, ec: zero } };
  }
  const look = (agency: Agency, on: Money) => {
    const table = tableOn(c.on, agency, c.tables);
    const found = table && contributionFor(table, on);
    if (!found) warnings.push(`No ${AGENCIES.find((x) => x.key === agency)!.label} table covers this pay, so it's ₱0. Add one under Deductions.`);
    return { table, found };
  };
  const notes: string[] = [];
  let owes: Shares;
  let due: Shares;
  let firstTook: Shares | null = null;
  let employer = { ...none, ec: zero };
  let base: Money;
  let onSalary: Money | null = null;
  const philhealthBase = dailyRate && monthlySalary(dailyRate);

  if (c.half === "first") {
    // Saved as it is, below ₱0 too, so a deduction still lowers the month's base.
    base = pay.plus(adjusted).minus(late);
    if (!base.greaterThan(0)) {
      owes = none;
      notes.push(`No pay this cutoff. Pag-IBIG and SSS come off the second cutoff${c.takenOn ? ` (${c.takenOn})` : ""}.`);
    } else {
      const sss = look("sss", base).found?.employee ?? zero;
      const pagibig = look("pagibig", base);
      owes = { sss, philhealth: zero, pagibig: (pagibig.table && fullMonthShare(pagibig.table)) || (pagibig.found?.employee ?? zero) };
    }
    due = { sss: peso(owes.sss.dividedBy(2)), philhealth: zero, pagibig: owes.pagibig };
  } else {
    const took = c.first?.took;
    const tookShares = took ? shares((a) => (a === "philhealth" ? 0 : took[a])) : none;
    firstTook = tookShares;
    base = peso(Decimal.max(pay.plus(adjusted).minus(late).plus(took?.gross ?? 0), 0));
    if (maternityPay !== null && philhealthBase?.greaterThan(base)) {
      base = philhealthBase;
      notes.push(`Contributions are on her usual monthly salary, ${formatPeso(base)} (${formatPeso(dailyRate!)} × ${WORK_DAYS_A_YEAR} ÷ 12), because of maternity leave.`);
    }
    // PhilHealth is owed when the month has pay, whatever its adjustments, or maternity leave, on the monthly basic salary.
    const monthPay = peso(pay.plus(took?.gross ?? 0).minus(took?.adjusted ?? 0));
    const owed = !monthPay.isZero() || maternityPay !== null;
    onSalary = owed ? philhealthBase : null;
    const on: Shares = { sss: base, pagibig: base, philhealth: owed ? (philhealthBase ?? monthPay) : zero };
    const found = Object.fromEntries(
      AGENCIES.map(({ key }) => [key, on[key].isZero() ? null : look(key, on[key]).found]),
    ) as Record<Agency, ReturnType<typeof contributionFor>>;
    owes = shares((a) => found[a]?.employee ?? 0);
    employer = { ...shares((a) => found[a]?.employer ?? 0), ec: found.sss?.ec ?? zero };
    due = shares((a) => owes[a].minus(tookShares[a]));
    if (c.first && !base.isZero() && new Decimal(took?.gross ?? 0).isZero()) notes.push("Includes Pag-IBIG and SSS from the first cutoff.");
  }

  // Refunds first, so they make room; then SSS, PhilHealth and Pag-IBIG.
  let room = Decimal.max(pay.minus(late).plus(maternityPay ?? 0), 0);
  const taken = { ...none };
  const short = { ...none };
  const order = [...AGENCIES].sort((x, y) => Number(due[y.key].isNegative()) - Number(due[x.key].isNegative()));
  for (const { key } of order) {
    const t = due[key].isNegative() ? due[key] : Decimal.min(due[key], room);
    taken[key] = peso(t);
    short[key] = peso(due[key].minus(t));
    room = room.minus(t);
  }
  const shortTotal = sum(Object.values(short));
  let notTaken: Shares | null = null;
  if (shortTotal.greaterThan(0)) {
    if (c.half === "first") notes.push("Pay this cutoff was too small for all of its Pag-IBIG and SSS, so the rest comes off the second cutoff.");
    else if (soFar) notes.push(`Pay so far doesn't cover ${formatPeso(shortTotal)} of contributions yet. ${SO_FAR}`);
    else {
      notTaken = short;
      warnings.push(`${formatPeso(shortTotal)} of contributions couldn't be taken without net pay going below ₱0. ${notTakenAdvice(maternityPay !== null)}`);
    }
  }
  return { half: c.half, base, philhealthBase: onSalary, owes, firstTook, notTaken, takenOn: c.half === "first" ? c.takenOn : null, waitsFor: null, notes, taken, employer };
}

/** What to do about contributions not taken, on the payslip and under Needs attention. A maternity month's are never taken back (PAY-4). */
export const notTakenAdvice = (maternityMonth: boolean) =>
  `The company remits it. ${maternityMonth ? "Don't take it back: it's a maternity leave month." : "To recover it, add a deduction adjustment."}`;

const hoursOf = (minutes: number) =>new Decimal(minutes).dividedBy(60).toDecimalPlaces(2).toString();

/** Overtime's working: "2 h × ₱80.63 × 125%", one part per rate it was paid at (PAY-11). */
export const overtimeWorking = (p: Payslip, money: (v: Decimal) => string) =>
  p.hourlyRate
    ? p.overtimeByRate.map((o) => `${hoursOf(o.minutes)} h × ${money(p.hourlyRate!)} × ${o.percent.toString()}%`).join(", ")
    : `${hoursOf(p.approvedOvertimeMinutes)} h, no rate`;

/** Night differential's working: the night hours, on their overtime rate, at the percent. */
export const nightWorking = (p: Payslip) => `${hoursOf(p.nightMinutes)} h after 10 PM, ${p.nightDifferentialPercent.toString()}% of the overtime rate`;

/** The regular-hours night differential's working: its night hours at each date's day rate (D11). */
export const regularNightWorking = (p: Payslip) => `${hoursOf(p.regularNightMinutes)} h after 10 PM in regular hours, ${p.nightDifferentialPercent.toString()}% of the day's rate`;

/** The detail beside withholding tax: the pay it's on. */
export const taxDetail = (p: Payslip, money: (v: Decimal) => string) =>
  // A minimum wage earner with no taxable pay all year still sees why they owe nothing.
  p.yearEnd && !(p.minimumWageEarner && p.yearEnd.taxable.isZero())
    ? `Tax on ${money(p.yearEnd.taxable)} for the year: ${money(p.yearEnd.due)}, less ${money(p.yearEnd.withheld)} withheld${p.yearEnd.previousWithheld.isZero() ? "" : ` (${money(p.yearEnd.previousWithheld)} by the previous employer)`}${p.notCovered ? `; none taken from ${EMPLOYMENT_TYPE_LABEL[p.employmentType].toLowerCase()} pay` : ""}`
  : p.minimumWageEarner ? (p.taxablePay?.isZero() === false ? `Minimum wage earner, on ${money(p.taxablePay)} taxable pay` : "Minimum wage earner: tax exempt")
  : p.taxablePay ? `on ${money(p.taxablePay)} taxable pay`
  : p.contributionsWaitFor ? `Waits for ${p.contributionsWaitFor}`
  : p.notCovered ? `None for ${EMPLOYMENT_TYPE_LABEL[p.employmentType].toLowerCase()}`
  : "not withheld";

/**
 * What sits beside one agency's line on the payslip, the PDF and the peek
 * (PAY-4): `elsewhere` when this payslip doesn't take it (another cutoff
 * does, or it waits), otherwise the working, or nothing when the plain
 * bracket explains it. Payslips saved before the split (v1 to v5) took
 * everything on the month end.
 */
export function contributionLine(p: Payslip, agency: Agency, money: (v: Decimal) => string): { detail?: string; elsewhere: boolean } {
  if (p.notCovered) return { detail: `None for ${EMPLOYMENT_TYPE_LABEL[p.employmentType].toLowerCase()}`, elsewhere: true };
  if (p.contributionsWaitFor) return { detail: `Waits for ${p.contributionsWaitFor}`, elsewhere: true };
  const notTaken = p.notTaken && p.notTaken[agency].greaterThan(0) ? `, ${money(p.notTaken[agency])} not taken` : "";
  if (p.contributionHalf === "first") {
    if (agency === "philhealth") return { detail: SECOND_CUTOFF, elsewhere: true };
    if (agency === "sss" && p.owes && !p.sss.isZero()) return { detail: `Half of ${money(p.owes.sss)}, first cutoff's pay`, elsewhere: false };
    return { elsewhere: false };
  }
  // PhilHealth is on the monthly basic salary, never split with the first cutoff.
  if (agency === "philhealth" && p.contributionHalf === "month_end" && p.philhealthBase) {
    return { detail: `On ${money(p.philhealthBase)} basic salary${p.dailyRate ? ` (${money(p.dailyRate)} × ${salaryWorking(p.dailyRate, p.philhealthBase)})` : ""}${notTaken}`, elsewhere: false };
  }
  if (p.contributionHalf === "month_end" && p.owes && p.firstTook && !p.firstTook[agency].isZero()) {
    return { detail: `Month owes ${money(p.owes[agency])}, first cutoff took ${money(p.firstTook[agency])}${notTaken}`, elsewhere: false };
  }
  if (notTaken) return { detail: notTaken.slice(2).replace(/^./, (c) => c.toUpperCase()), elsewhere: false };
  if (!p.contributionHalf && !p.contributionBase) return { detail: SECOND_CUTOFF, elsewhere: true };
  return { elsewhere: false };
}

// The second cutoff is the month's month-end one (Super Admin, 2026-11-10).
const SECOND_CUTOFF = "Deducted on the second cutoff's pay";

// A payslip as saved when a cutoff is approved: plain JSON, amounts as strings
// so nothing is lost to floating point. `fromSaved` rebuilds the same object.
export type SavedPayslip = ReturnType<typeof toSaved>;

// Whether a leave line is priced: from v21 maternity leave allocation days are paid (PAY-27).
export const leavePaid = (p: Pick<Payslip, "unpaidAllocation">, k: (typeof LEAVE_LINES)[number]) => k.paid && !(p.unpaidAllocation && k.days === "allocationDays");

const leaveDaysOf = (p: Partial<Record<LeaveDays, number>>) => Object.fromEntries(LEAVE_LINES.map((k) => [k.days, p[k.days] ?? 0])) as Record<LeaveDays, number>;

export function toSaved(p: Payslip) {
  return {
    v: 24,
    dailyRate: p.dailyRate?.toFixed(2) ?? null,
    hourlyRate: p.hourlyRate?.toFixed(2) ?? null,
    overtimeByRate: p.overtimeByRate.map((o) => ({ percent: o.percent.toString(), minutes: o.minutes })),
    overtimePay: p.overtimePay.toFixed(2),
    nightMinutes: p.nightMinutes,
    nightDifferentialPercent: p.nightDifferentialPercent.toString(),
    nightDifferential: p.nightDifferential.toFixed(2),
    regularNightMinutes: p.regularNightMinutes,
    regularNightDifferential: p.regularNightDifferential.toFixed(2),
    rateChanged: p.rateChanged,
    daysWorked: p.daysWorked,
    halfDays: p.halfDays,
    ...leaveDaysOf(p),
    unusedLeaveDays: p.unusedLeaveDays,
    otherBenefits: p.otherBenefits.toFixed(2),
    holidays: p.holidays,
    premiumDays: p.premiumDays,
    paidDays: p.paidDays.toString(),
    gross: p.gross.toFixed(2),
    earnings: p.earnings && (Object.fromEntries(Object.entries(p.earnings).map(([k, v]) => [k, v.toFixed(2)])) as Record<EarningKind, string>),
    basicPay: p.basicPay.toFixed(2),
    baleDays: p.baleDays.toString(),
    bale: p.bale.toFixed(2),
    sss: p.sss.toFixed(2),
    philhealth: p.philhealth.toFixed(2),
    pagibig: p.pagibig.toFixed(2),
    employmentType: p.employmentType,
    contributionHalf: p.contributionHalf,
    contributionBase: p.contributionBase?.toFixed(2) ?? null,
    philhealthBase: p.philhealthBase?.toFixed(2) ?? null,
    owes: p.owes && { sss: p.owes.sss.toFixed(2), philhealth: p.owes.philhealth.toFixed(2), pagibig: p.owes.pagibig.toFixed(2) },
    firstTook: p.firstTook && { sss: p.firstTook.sss.toFixed(2), philhealth: p.firstTook.philhealth.toFixed(2), pagibig: p.firstTook.pagibig.toFixed(2) },
    notTaken: p.notTaken && { sss: p.notTaken.sss.toFixed(2), philhealth: p.notTaken.philhealth.toFixed(2), pagibig: p.notTaken.pagibig.toFixed(2) },
    contributionsTakenOn: p.contributionsTakenOn,
    notes: p.notes,
    employer: {
      sss: p.employer.sss.toFixed(2),
      philhealth: p.employer.philhealth.toFixed(2),
      pagibig: p.employer.pagibig.toFixed(2),
      ec: p.employer.ec.toFixed(2),
    },
    lateMinutes: p.lateMinutes,
    undertimeMinutes: p.undertimeMinutes,
    lateUndertime: p.lateUndertime.toFixed(2),
    taxablePay: p.taxablePay?.toFixed(2) ?? null,
    minimumWageEarner: p.minimumWageEarner,
    yearEnd: p.yearEnd && {
      taxable: p.yearEnd.taxable.toFixed(2),
      due: p.yearEnd.due.toFixed(2),
      withheld: p.yearEnd.withheld.toFixed(2),
      previousWithheld: p.yearEnd.previousWithheld.toFixed(2),
    },
    withholdingTax: p.withholdingTax.toFixed(2),
    deductions: p.deductions.toFixed(2),
    adjustments: p.adjustments.map((a) => ({ amount: a.amount.toFixed(2), reason: a.reason, kind: a.kind, taxable: a.taxable })),
    adjustmentTotal: p.adjustmentTotal.toFixed(2),
    net: p.net.toFixed(2),
    approvedOvertimeMinutes: p.approvedOvertimeMinutes,
    warnings: p.warnings,
    finalPay: p.finalPay,
    governmentLoans: p.governmentLoans.map((l) => ({ id: l.id, kind: l.kind, amount: l.amount.toFixed(2), notTaken: l.notTaken.toFixed(2) })),
    payBasis: p.payBasis,
    fixedDays: p.fixedDays,
  };
}

const employmentType = (t: string | undefined): EmploymentType => (t === "part_time" ? "project_based" : ((t ?? "regular") as EmploymentType));

// What older saved payslips held that v10 doesn't.
type Legacy = { overtimePercent?: string; overtimeByRate?: SavedPayslip["overtimeByRate"] };

export function fromSaved(saved: SavedPayslip): Payslip {
  const s = saved as Omit<SavedPayslip, keyof Legacy> & Legacy;
  const d = (v: string) => new Decimal(v);
  const amounts = (a: Record<Agency, string> | null | undefined) => (a ? { sss: d(a.sss), philhealth: d(a.philhealth), pagibig: d(a.pagibig) } : null);
  return {
    ...s,
    dailyRate: s.dailyRate === null ? null : d(s.dailyRate),
    // Payslips saved before overtime pay (v1 to v3) paid none.
    hourlyRate: s.hourlyRate ? d(s.hourlyRate) : null,
    // Before v10 every overtime hour had one percent (125 to start).
    overtimeByRate: s.overtimeByRate
      ? s.overtimeByRate.map((o) => ({ percent: d(o.percent), minutes: o.minutes }))
      : s.approvedOvertimeMinutes
        ? [{ percent: d(s.overtimePercent ?? "125"), minutes: s.approvedOvertimeMinutes }]
        : [],
    overtimePay: d(s.overtimePay ?? "0"),
    nightMinutes: s.nightMinutes ?? 0,
    nightDifferentialPercent: d(s.nightDifferentialPercent ?? "10"),
    nightDifferential: d(s.nightDifferential ?? "0"),
    regularNightMinutes: s.regularNightMinutes ?? 0,
    regularNightDifferential: d(s.regularNightDifferential ?? "0"),
    paidDays: d(s.paidDays),
    gross: d(s.gross),
    // Payslips saved before earnings parts (v1 to v4) count as not split.
    // v5 and v6 had no premium part; before v8 the leave part was service incentive leave only;
    // before v15 there was no 13th month part; before v16 no regular-hours night part; before v24 no fixed days.
    earnings: s.earnings
      ? ({ premium: d("0"), nightDifferential: d("0"), regularNightDifferential: d("0"), unusedLeave: d("0"), thirteenthMonth: d("0"), fixedDays: d("0"), ...Object.fromEntries(Object.entries(s.earnings).map(([k, v]) => [k === "annualLeave" ? "paidLeave" : k, d(v)])) } as Record<EarningKind, Money>)
      : null,
    premiumDays: s.premiumDays ?? 0,
    // A kind added after a payslip was saved has 0 days (sick leave before v8).
    ...leaveDaysOf(s),
    unusedLeaveDays: s.unusedLeaveDays ?? 0,
    // Before v17 unused leave past the de minimis was taxed on its cutoff, and there were no other benefits.
    otherBenefits: d(s.otherBenefits ?? "0"),
    // Before v18 basic pay left out wage differentials and basic corrections; it reads back as saved.
    basicPay: d(s.basicPay ?? s.gross),
    baleDays: d(s.baleDays),
    bale: d(s.bale),
    sss: d(s.sss),
    philhealth: d(s.philhealth),
    pagibig: d(s.pagibig),
    // Payslips saved before employment types (v1 to v5) were all regular; part_time
    // was renamed project_based (v12).
    employmentType: employmentType(s.employmentType),
    // Only regulars paid contributions and tax before v12 and from v23 (2026-12-16).
    notCovered: (s.employmentType ?? "regular") !== "regular" && ((s.v ?? 1) < 12 || (s.v ?? 1) >= 23),
    unpaidAllocation: (s.v ?? 1) < 21,
    // Before the split (v1 to v5) the month end took everything; v1 has no base or employer shares.
    contributionHalf: s.contributionHalf ?? null,
    contributionBase: s.contributionBase ? d(s.contributionBase) : null,
    // Before v9 PhilHealth was on the month's pay, the contribution base.
    philhealthBase: s.philhealthBase ? d(s.philhealthBase) : null,
    owes: amounts(s.owes),
    firstTook: amounts(s.firstTook),
    notTaken: amounts(s.notTaken),
    contributionsTakenOn: s.contributionsTakenOn ?? null,
    notes: s.notes ?? [],
    // A cutoff with a blocker or a wait is never approved, so saved payslips have neither.
    contributionsWaitFor: null,
    maternityMonth: false,
    blockers: [],
    employer: {
      sss: d(s.employer?.sss ?? "0"),
      philhealth: d(s.employer?.philhealth ?? "0"),
      pagibig: d(s.employer?.pagibig ?? "0"),
      ec: d(s.employer?.ec ?? "0"),
    },
    lateUndertime: d(s.lateUndertime),
    // Payslips saved before withholding tax (v1, v2) took none.
    taxablePay: s.taxablePay ? d(s.taxablePay) : null,
    minimumWageEarner: s.minimumWageEarner ?? false,
    // Before v11 no payslip had a year-end adjustment.
    yearEnd: s.yearEnd
      ? { taxable: d(s.yearEnd.taxable), due: d(s.yearEnd.due), withheld: d(s.yearEnd.withheld), previousWithheld: d(s.yearEnd.previousWithheld) }
      : null,
    withholdingTax: d(s.withholdingTax ?? "0"),
    deductions: d(s.deductions),
    adjustments: s.adjustments.map((a) => ({ amount: d(a.amount), reason: a.reason, kind: a.kind ?? "other", taxable: a.taxable ?? a.kind === "wage_differential" })),
    adjustmentTotal: d(s.adjustmentTotal),
    net: d(s.net),
    // Before v14 no payslip was marked final pay.
    finalPay: s.finalPay ?? null,
    // Before v19 no payslip took government loans.
    governmentLoans: (s.governmentLoans ?? []).map((l) => ({ id: l.id, kind: l.kind, amount: d(l.amount), notTaken: d(l.notTaken) })),
    // Before v24 everyone was on daily pay (PAY-28).
    payBasis: s.payBasis ?? "daily",
    fixedDays: s.fixedDays ?? 0,
  };
}

/**
 * A cutoff's totals from its payslips' own lines (deductions-and-totals ticket
 * 09). Deductions add up the deduction lines, never gross minus net, so an
 * adjustment that adds pay doesn't show as a negative deduction; net = gross −
 * deductions + adjustments holds to the centavo because each payslip's does.
 */
export function cutoffTotals(payslips: Pick<Payslip, "gross" | "deductions" | "adjustmentTotal" | "net">[]) {
  const gross = sum(payslips.map((p) => p.gross));
  const deductions = sum(payslips.map((p) => p.deductions));
  return {
    gross,
    deductions,
    adjustments: sum(payslips.map((p) => p.adjustmentTotal)),
    net: sum(payslips.map((p) => p.net)),
  };
}

const DEDUCTION_PARTS = [
  ["sss", "SSS"],
  ["philhealth", "PhilHealth"],
  ["pagibig", "Pag-IBIG"],
  ["withholdingTax", "Withholding tax"],
  ["bale", "Cash advance"],
  ["lateUndertime", "Late / undertime"],
] as const;

/**
 * What a cutoff's deductions are made of (deductions-and-totals ticket 10):
 * every deduction line, ₱0 ones included, adding up to the deductions total to
 * the centavo, each with its percent of it.
 */
export function deductionParts(payslips: (Pick<Payslip, (typeof DEDUCTION_PARTS)[number][0]> & { governmentLoans: { amount: Money }[] })[]) {
  const parts = [
    ...DEDUCTION_PARTS.map(([key, label]) => ({ key, label, amount: sum(payslips.map((p) => p[key])) })),
    { key: "governmentLoans" as const, label: "Government loans", amount: sum(payslips.flatMap((p) => p.governmentLoans.map((l) => l.amount))) },
  ];
  // A refund (a second cutoff's Pag-IBIG, a year-end tax refund) is below ₱0: shares are of what was taken.
  const percents = percentsOf(parts.map((p) => Decimal.max(p.amount, 0)));
  return parts.map((p, i) => ({ ...p, percent: percents[i]! }));
}

/** DOLE's premium for work on a rest day or holiday; ₱0 on payslips saved before it. */
export const premiumOf = (p: Pick<Payslip, "earnings">): Money => p.earnings?.premium ?? peso(0);
