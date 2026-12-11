import { addDays } from "./cutoffs";

// A separated employee's final cutoff (PAY-26, final-pay ticket 04): the
// earliest cutoff not yet approved that ends on or after their last day of
// work. Their payslip there is their final pay. Pure: payroll/payslips.ts and
// the employee page load the cutoffs and the saved final payslips.

export type CutoffRef = { id: string; period_start: string; period_end: string; status: string };

/**
 * The employee's final cutoff, or null when they aren't separated, a saved
 * final payslip already has this last day of work (a rehire who leaves again
 * gets final pay again, decision 22), or no cutoff not yet approved reaches it.
 * `cutoffs`: every cutoff not archived; `paidFor`: the last days of work on
 * their saved final payslips.
 */
export function finalCutoff<C extends CutoffRef>(e: { status: string; separated_on: string | null }, cutoffs: C[], paidFor: string[]): C | null {
  const day = e.separated_on;
  if (e.status !== "separated" || !day || paidFor.includes(day)) return null;
  return (
    cutoffs
      .filter((c) => c.status !== "approved" && c.status !== "locked" && c.period_end >= day)
      .sort((a, b) => (a.period_start < b.period_start ? -1 : 1))[0] ?? null
  );
}

/** Final pay is due within 30 days of the last day of work (LA 06-2020). */
export const finalPayDue = (separatedOn: string) => addDays(separatedOn, 30);

/** A pay day after the due date: Needs attention warns, never blocks (final-pay ticket 07). */
export const finalPayLate = (separatedOn: string, payDay: string) => payDay > finalPayDue(separatedOn);
