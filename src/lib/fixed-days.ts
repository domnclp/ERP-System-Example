import { cutoffDays } from "./cutoffs";

// The days fixed pay pays on a cutoff (PAY-28). Pure: the payroll builder and
// the 13th-month estimate pass the dates in.

/** A full cutoff on fixed pay pays 13 days, half of a 26-day month. */
export const FIXED_DAYS = 13;

/**
 * The fixed day count: each day of the cutoff they were employed (from the
 * hire date, up to the separation date) that isn't a rest day, at most 13.
 * Employed on every one of them, it's 13 however many there are. Maternity
 * leave days that aren't rest days then come off it, so fixed pay and the
 * salary differential (PAY-27) never pay the same day twice.
 * `from` counts from a later day only, such as a wage differential's start.
 */
export function fixedDayCount(p: {
  period: { start: string; end: string };
  restDays: number[];
  hireDate: string | null;
  separatedOn: string | null;
  maternity?: { start: string; end: string }[];
  from?: string;
}): number {
  const first = [p.period.start, p.from ?? "", p.hireDate ?? ""].sort().at(-1)!;
  const last = p.separatedOn && p.separatedOn < p.period.end ? p.separatedOn : p.period.end;
  const working = cutoffDays(p.period.start, p.period.end, p.restDays, []).days.filter((d) => !d.rest).map((d) => d.date);
  const employed = working.filter((d) => first <= d && d <= last);
  const onLeave = employed.filter((d) => p.maternity?.some((m) => m.start <= d && d <= m.end)).length;
  const days = employed.length && employed.length === working.length ? FIXED_DAYS : Math.min(employed.length, FIXED_DAYS);
  return Math.max(days - onLeave, 0);
}
