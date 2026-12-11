import { addDays } from "./cutoffs";
import { formatDayMonth } from "./dates";
import { formatPeso, peso, type Money } from "./money";

// Which daily rate applies on a date (PAY-2). Pure: callers pass the rows.
//
// - Every rate is the employee's own; archived rows are left out by the caller.
// - Only rates whose effective date is on or before the date count, and the
//   latest of those wins.
//
// Dates are ISO strings (YYYY-MM-DD), which compare correctly as text.

export type RateRow = { dailyRate: string | number; effectiveDate: string };

export type ResolvedRate = { dailyRate: Money; effectiveDate: string };

export function rateOn(date: string, rates: RateRow[]): ResolvedRate | null {
  let best: RateRow | undefined;
  for (const row of rates) {
    if (row.effectiveDate > date) continue;
    if (!best || row.effectiveDate > best.effectiveDate) best = row;
  }
  return best ? { dailyRate: peso(best.dailyRate), effectiveDate: best.effectiveDate } : null;
}

/** Minimum wage versions are dated rows like rates; null before the first one. */
export const minimumOn = (date: string, minimums: RateRow[]) => rateOn(date, minimums)?.dailyRate ?? null;

type CutoffRow = { periodStart: string; periodEnd: string; status: string };

/**
 * The first day a new rate may start on or after `from` (contribution-split
 * ticket 04): an open cutoff's first day, or the day after the last cutoff.
 */
export function nextRateStart(from: string, cutoffs: CutoffRow[]) {
  const open = cutoffs
    .filter((c) => c.status === "open" && c.periodStart >= from)
    .map((c) => c.periodStart)
    .sort()[0];
  const last = cutoffs.map((c) => c.periodEnd).sort().at(-1);
  return open ?? (last && last >= from ? addDays(last, 1) : from);
}

/**
 * Why a new rate can't be saved, or null (PAY-2, contribution-split ticket
 * 04). It starts on an open cutoff's first day or after the last cutoff, never
 * inside one, and it's at least the minimum wage in force then (everyone's, PAY-24).
 * An employee's first rate may start on any day of an open cutoff (a new hire).
 * The database checks the same.
 */
export function checkRate(
  rate: RateRow,
  context: { cutoffs: CutoffRow[]; minimums: RateRow[]; first?: boolean },
): string | null {
  const { effectiveDate } = rate;
  const last = context.cutoffs.map((c) => c.periodEnd).sort().at(-1);
  const startsOpen = context.cutoffs.some(
    (c) => c.status === "open" && (context.first ? c.periodStart <= effectiveDate && effectiveDate <= c.periodEnd : c.periodStart === effectiveDate),
  );
  if (last && effectiveDate <= last && !startsOpen) {
    const next = nextRateStart(effectiveDate, context.cutoffs);
    const why = next > last ? "after the last cutoff" : "the next open cutoff's first day";
    return `A rate can't start in the middle of a cutoff. Start it on ${formatDayMonth(next)}, ${why}.`;
  }
  const minimum = minimumOn(effectiveDate, context.minimums);
  if (minimum && peso(rate.dailyRate).lessThan(minimum)) {
    return `A daily rate can't be below the ${formatPeso(minimum)} minimum wage.`;
  }
  return null;
}
