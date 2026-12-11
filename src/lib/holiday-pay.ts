import Decimal from "decimal.js";
import { isLeave, type AttendanceStatus } from "./attendance";
import { addDays, cutoffDays, type Holiday } from "./cutoffs";
import { peso, type Money } from "./money";

// The Holidays page's pay guide (PAY-17): what one day pays, as a share of the
// daily rate, built from the payslip's own premiums so the two never disagree.
// Pure: no database.

// DOLE's premium on top of the day's pay for a day worked (PAY-17): a rest
// day 30%, a special non-working day 30% (50% on a rest day), a regular
// holiday 0% (its holiday pay makes 200%) or 60% on a rest day, for 260%.
export const PREMIUM = { rest: 0.3, special_non_working: 0.3, special_non_working_rest: 0.5, regular: 0, regular_rest: 0.6 } as const;

export type GuideDay = "ordinary" | "rest" | "special" | "special_rest" | "special_working" | "regular" | "regular_rest";
export type GuideWork = "whole" | "half" | "none";

// The day's pay plus its premium; a worked regular holiday also gets its full
// holiday pay, half day or not, and an unworked one gets the holiday pay alone.
const worked = (premium: number, holiday: number) => ({
  whole: 1 + premium + holiday,
  half: 0.5 + premium / 2 + holiday,
  none: holiday,
});

export const PAY_GUIDE: { day: GuideDay; label: string; note?: string; shares: Record<GuideWork, number> }[] = [
  { day: "ordinary", label: "Ordinary working day", shares: worked(0, 0) },
  { day: "rest", label: "Rest day", shares: worked(PREMIUM.rest, 0) },
  { day: "special", label: "Special non-working day", note: "No work, no pay", shares: worked(PREMIUM.special_non_working, 0) },
  { day: "special_rest", label: "Special non-working day on a rest day", shares: worked(PREMIUM.special_non_working_rest, 0) },
  { day: "special_working", label: "Special working day", note: "An ordinary day; on a rest day, a rest day", shares: worked(0, 0) },
  { day: "regular", label: "Regular holiday", shares: worked(PREMIUM.regular, 1) },
  { day: "regular_rest", label: "Regular holiday on a rest day", shares: worked(PREMIUM.regular_rest, 1) },
];

/** "130%": a share of the daily rate as a whole percent. */
export const percentOf = (share: number) => `${new Decimal(share).times(100).toDecimalPlaces(0).toString()}%`;

/** What one day pays at a daily rate. */
export function guidePay(rate: Decimal.Value, day: GuideDay, work: GuideWork): { share: number; pay: Money } {
  const share = PAY_GUIDE.find((r) => r.day === day)!.shares[work];
  return { share, pay: peso(new Decimal(rate).times(share)) };
}

/** Which guide row a cutoff day is: its holiday kind, and whether it's a rest day. */
export function guideDayOf(day: { rest: boolean; kind: "work" | "rest" | "holiday"; holiday: { kind: string } | null }): GuideDay {
  const off = day.kind === "holiday" ? day.holiday!.kind : null;
  if (off === "regular") return day.rest ? "regular_rest" : "regular";
  if (off) return day.rest ? "special_rest" : "special";
  return day.rest ? "rest" : "ordinary";
}

/**
 * A kind of day's rates as shares of the hourly or daily rate (PAY-11, PAY-13):
 * - work: what a whole day worked pays;
 * - overtime: DOLE's overtime rate, 30% on top of the day's own rate (Art. 87),
 *   25% on an ordinary or special working day;
 * - late: what a late or undertime hour takes back, the work share less what
 *   the day pays unworked, so a regular holiday's holiday pay stays (DOLE has
 *   no written rule; this follows its holiday pay rules).
 * Night differential is a percent of the hour's own share (Art. 86).
 */
export function dayRates(day: GuideDay) {
  const { whole, none } = PAY_GUIDE.find((r) => r.day === day)!.shares;
  const work = new Decimal(whole);
  return {
    work,
    overtime: work.times(day === "ordinary" || day === "special_working" ? 1.25 : 1.3),
    late: work.minus(none),
  };
}

/**
 * One day's overtime, night differential, late and undertime at a daily rate,
 * priced as the payslip prices them (PAY-11, PAY-13): the hourly rate to the
 * centavo, each line rounded once, night hours capped at the overtime hours.
 * For the Deductions rail's Overtime pay tab.
 */
export function dayExtras(
  rate: Decimal.Value,
  day: GuideDay,
  t: { overtimeMinutes: number; nightMinutes: number; lateMinutes: number; undertimeMinutes: number; nightPercent: Decimal.Value },
) {
  const rates = dayRates(day);
  const hourly = peso(new Decimal(rate).dividedBy(8));
  const night = Math.min(t.nightMinutes, t.overtimeMinutes);
  const perMinute = (minutes: number, share: Decimal) => peso(hourly.times(share).times(minutes).dividedBy(60));
  return {
    rates,
    hourly,
    nightMinutes: night,
    overtime: perMinute(t.overtimeMinutes, rates.overtime),
    night: peso(hourly.times(rates.overtime).times(night).dividedBy(60).times(t.nightPercent).dividedBy(100)),
    late: perMinute(t.lateMinutes, rates.late),
    undertime: perMinute(t.undertimeMinutes, rates.late),
  };
}

/** How far back the last working day before a holiday is looked for. */
export const HOLIDAY_LOOKBACK_DAYS = 14;

/**
 * Holidays turn into Holiday by themselves once their date has passed
 * (contribution-split ticket 05). Once a cutoff leaves Open, every holiday in it
 * counts, so approving before a holiday at the period's end still pays it.
 */
export const holidaysPaidBefore = (status: string, today: string) => (status === "open" ? today : "9999-12-31");

/** The days just before a period, with their kinds, for the holiday look-back. */
export const lookbackDays = (start: string, restDays: number[], holidays: Holiday[]) =>
  cutoffDays(addDays(start, -HOLIDAY_LOOKBACK_DAYS), addDays(start, -1), restDays, holidays).days;

type RuleDay = { date: string; kind: "work" | "rest" | "holiday"; holiday: { kind: string } | null };
type Entries = Map<string, { status: AttendanceStatus }>;

/**
 * DOLE's rule for an unworked regular holiday (PAY-17): no holiday pay for
 * someone absent on the last working day before it. Walking back from the
 * holiday, rest days and holidays they didn't work are skipped; a day they
 * worked (a holiday included, so two holidays in a row stay paid) or took leave
 * of any kind, paid or not, settles it as paid. Only an Absent entry on a working day blocks it;
 * nothing entered, or no working day since they were hired, doesn't.
 */
function absentBefore(date: string, days: RuleDay[], entries: Entries, hireDate: string | null): boolean {
  const earlier = days.filter((d) => d.date < date).sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const d of earlier) {
    if (hireDate && d.date < hireDate) return false;
    const status = entries.get(d.date)?.status;
    if (status === "present" || status === "half_day" || isLeave(status)) return false;
    if (d.kind === "work") return status === "absent";
  }
  return false;
}

export type HolidayStatus = "paid" | "automatic" | "blocked" | "not_paid";

/**
 * Whether each regular holiday in a cutoff is paid (PAY-17). The payslip pays
 * "paid" and "automatic"; the employee's sheet shows "automatic" and "blocked".
 * - paid: worked, or Holiday entered by hand;
 * - automatic: nothing entered, the date is before `paidBefore`;
 * - blocked: it would be paid, but they were absent on the working day before
 *   (`daysBefore` and the entries in `entries` reach back past the cutoff start);
 * - not_paid: before the hire date, after `separatedOn` (the last day of
 *   work; null means no end), not worked inside a maternity leave period
 *   (PAY-27: her full pay for the period already pays it), or none of the above.
 */
export function holidayStatuses(i: {
  days: RuleDay[];
  daysBefore?: RuleDay[];
  entries: Entries;
  hireDate: string | null;
  separatedOn: string | null;
  paidBefore: string;
  maternity?: { start: string; end: string }[];
}): Map<string, HolidayStatus> {
  const all = [...(i.daysBefore ?? []), ...i.days];
  const out = new Map<string, HolidayStatus>();
  for (const day of i.days) {
    if (day.kind !== "holiday" || day.holiday?.kind !== "regular") continue;
    const status = i.entries.get(day.date)?.status;
    const worked = status === "present" || status === "half_day";
    const asked = status === "holiday" || (!status && day.date < i.paidBefore);
    out.set(
      day.date,
      (i.hireDate && day.date < i.hireDate) || (i.separatedOn && day.date > i.separatedOn) ? "not_paid"
      : worked ? "paid"
      : !asked || i.maternity?.some((m) => m.start <= day.date && day.date <= m.end) ? "not_paid"
      : absentBefore(day.date, all, i.entries, i.hireDate) ? "blocked"
      : status ? "paid" : "automatic",
    );
  }
  return out;
}
