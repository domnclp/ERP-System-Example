import Decimal from "decimal.js";
import { peso, sum, type Money } from "./money";
import { GOVERNMENT_LOAN_KINDS, type GovernmentLoanKind } from "./government-loans";

// Contribution tables (PAY-4): each agency's official schedule of monthly pay
// brackets, stored with the date it starts. Contributions are taken once a
// month, on the second cutoff, from the month's gross pay. Pure: no database.

export type Agency = "sss" | "philhealth" | "pagibig";
export const AGENCIES: { key: Agency; label: string }[] = [
  { key: "sss", label: "SSS" },
  { key: "philhealth", label: "PhilHealth" },
  { key: "pagibig", label: "Pag-IBIG" },
];

/** A fixed peso amount, or a percent of the month's pay ("2.5" for 2.5%). */
export type Share = { kind: "fixed" | "percent"; value: Decimal.Value };
/** One bracket of monthly pay, from and to inclusive; the last row's `to` is null. */
export type ContributionRow = { from: Decimal.Value; to: Decimal.Value | null; employee: Share; employer: Share; ec: Decimal.Value };
export type ContributionTable = { id?: string; agency: Agency; effectiveDate: string; rows: ContributionRow[] };
export type Contribution = { employee: Money; employer: Money; ec: Money };

/** The agency's table in force on a date: the latest one started on or before it. */
export function tableOn(date: string, agency: Agency, tables: ContributionTable[]) {
  return tables
    .filter((t) => t.agency === agency && t.effectiveDate <= date)
    .reduce<ContributionTable | null>((best, t) => (!best || t.effectiveDate > best.effectiveDate ? t : best), null);
}

const share = (s: Share, pay: Money) => peso(s.kind === "fixed" ? s.value : pay.times(s.value).dividedBy(100));

/** The shares for a month's pay, from the bracket it falls in. Null when no row covers it. */
export function contributionFor(table: ContributionTable, monthPay: Decimal.Value): Contribution | null {
  const pay = peso(monthPay);
  const row = table.rows.find((r) => pay.gte(r.from) && (r.to === null || pay.lte(r.to)));
  return row ? { employee: share(row.employee, pay), employer: share(row.employer, pay), ec: peso(row.ec) } : null;
}

/** The fixed employee share of a table's open-ended top row, like Pag-IBIG's ₱200; null when it's a percent. */
export function fullMonthShare(table: ContributionTable) {
  const top = table.rows.find((r) => r.to === null);
  return top?.employee.kind === "fixed" ? peso(top.employee.value) : null;
}

/**
 * How a month's pay gives the employee's share, for the payslip PDF: the
 * percent of the pay, or the bracket that sets a fixed share. Null when no row
 * covers it.
 */
export function contributionBasis(table: ContributionTable, monthPay: Decimal.Value, money: (v: Decimal) => string, what = "base") {
  const pay = peso(monthPay);
  const row = table.rows.find((r) => pay.gte(r.from) && (r.to === null || pay.lte(r.to)));
  if (!row) return null;
  if (row.employee.kind === "percent") return `${new Decimal(row.employee.value).toString()}% × ${money(pay)} ${what}`;
  const bracket = row.to === null ? `${money(new Decimal(row.from))} and up` : `${money(new Decimal(row.from))}–${money(new Decimal(row.to))}`;
  return `${money(pay)} ${what}, bracket ${bracket}`;
}

export type Remittance = { employee: Money; coveredByEmployer: Money; employer: Money; ec: Money; total: Money };

/** Whether an employee's month belongs on the remittance lists: contractual and project-based pay has no contributions, so only a loan puts them there (PAY-4). */
export const remitsFor = (payslips: { notCovered: boolean; governmentLoans: unknown[] }[]) => payslips.some((p) => !p.notCovered || p.governmentLoans.length > 0);

/**
 * What each agency bills for saved payslips (PAY-21): the employee share,
 * including what pay couldn't cover (covered by employer), the employer share,
 * EC (SSS only) and the total.
 */
export function remittanceFigures(
  payslips: (Record<Agency, Decimal.Value> & {
    employer: Record<Agency, Decimal.Value> & { ec: Decimal.Value };
    notTaken?: Record<Agency, Decimal.Value> | null;
  })[],
): Record<Agency, Remittance> {
  const one = (agency: Agency): Remittance => {
    const coveredByEmployer = sum(payslips.map((p) => p.notTaken?.[agency] ?? 0));
    const employee = sum([...payslips.map((p) => p[agency]), coveredByEmployer]);
    const employer = sum(payslips.map((p) => p.employer[agency]));
    const ec = agency === "sss" ? sum(payslips.map((p) => p.employer.ec)) : peso(0);
    return { employee, coveredByEmployer, employer, ec, total: sum([employee, employer, ec]) };
  };
  return { sss: one("sss"), philhealth: one("philhealth"), pagibig: one("pagibig") };
}

export type LoanRemittance = { kind: GovernmentLoanKind; taken: Money; notTaken: Money };

/**
 * One employee's government loan payments in a month's saved payslips (PAY-4,
 * PAY-21), by kind in the kinds' order: what the payslips took, which is
 * remitted, and what they couldn't, to check against the agency's next billing.
 * At final pay an SSS loan's not taken is the leaver's unpaid balance, which the
 * employer reports to SSS (PAY-26, open question A6).
 */
export function loanRemittanceFigures(payslips: { governmentLoans: { kind: GovernmentLoanKind; amount: Decimal.Value; notTaken: Decimal.Value }[] }[]): LoanRemittance[] {
  const lines = payslips.flatMap((p) => p.governmentLoans);
  return (Object.keys(GOVERNMENT_LOAN_KINDS) as GovernmentLoanKind[])
    .map((kind) => {
      const of = lines.filter((l) => l.kind === kind);
      return of.length ? { kind, taken: sum(of.map((l) => peso(l.amount))), notTaken: sum(of.map((l) => peso(l.notTaken))) } : null;
    })
    .filter((l) => l !== null);
}

export type LoanPayment = LoanRemittance & { id: string };

/**
 * One employee's government loan payments in a month's saved payslips, one
 * per loan, so two loans of one kind stay apart (PAY-4). Pag-IBIG's STLRF
 * (PAY-21) lists each loan on its own row. In the kinds' order, then the
 * order the loans first appear.
 */
export function loanPayments(payslips: { governmentLoans: { id: string; kind: GovernmentLoanKind; amount: Decimal.Value; notTaken: Decimal.Value }[] }[]): LoanPayment[] {
  const lines = payslips.flatMap((p) => p.governmentLoans);
  const kinds = Object.keys(GOVERNMENT_LOAN_KINDS) as GovernmentLoanKind[];
  return [...new Set(lines.map((l) => l.id))]
    .map((id) => {
      const of = lines.filter((l) => l.id === id);
      return { id, kind: of[0]!.kind, taken: sum(of.map((l) => peso(l.amount))), notTaken: sum(of.map((l) => peso(l.notTaken))) };
    })
    .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
}

type MonthCutoff ={ id: string; period_start: string; period_end: string; status: string; pay_month: string; half: "first" | "month_end" };

/**
 * What the cutoff's month still lacks (deductions-and-totals ticket 13, by the
 * marks of contribution-split ticket 02): for a first cutoff, the second
 * cutoff that takes the rest of its contributions; for a second cutoff, its
 * month's first cutoff while that isn't approved yet, which holds it back (PAY-4).
 */
export function monthChecks<T extends MonthCutoff>(cutoff: MonthCutoff, cutoffs: T[]) {
  const month = cutoffs.filter((c) => c.id !== cutoff.id && c.pay_month === cutoff.pay_month);
  return {
    missingMonthEnd: cutoff.half === "first" && !month.some((c) => c.half === "month_end") ? cutoff.pay_month : null,
    earlierUnapproved: cutoff.half === "month_end" ? month.filter((c) => c.half === "first" && (c.status === "open" || c.status === "in_review")) : [],
  };
}
