// What's inside a cutoff (PAY-3): working days, rest days and holidays, and the
// rules a cutoff's dates follow.
// Pure: dates are ISO strings (YYYY-MM-DD) handled as UTC calendar days, so the
// server's time zone never shifts them.

import { passed } from "./cutoff-membership";
import { formatDayMonth, formatDayRange, formatFullDayMonth, formatMonthYear, formatPeriod, formatWeekday } from "./dates";

export type Holiday = { date: string; name: string; kind: "regular" | "special_non_working" | "special_working" };

const DAY = 86_400_000;

/** An Open cutoff can't be sent for review while attendance needs a look or requests wait (ATT-10). */
export function reviewBlocked(c: { attendance: number; requestsWaiting: number }) {
  return c.attendance > 0 || c.requestsWaiting > 0;
}

export function toDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`);
}

export function toIso(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number) {
  return toIso(new Date(toDate(iso).getTime() + days * DAY));
}

// A day people work: not a rest day, and not a holiday unless it's a special
// working day.
export function isWorkingDay(date: string, restDays: number[], holidays: Holiday[]) {
  const holiday = holidays.find((h) => h.date === date);
  if (holiday) return holiday.kind === "special_working";
  return !restDays.includes(toDate(date).getUTCDay());
}

// The cutoffs whose pay day isn't a working day, after a holiday is added or
// the rest days change (PAY-18). Saving those is never refused; the admin is
// told which cutoffs need another pay day.
export function payDaysOff<C extends { payDay: string }>(cutoffs: C[], restDays: number[], holidays: Holiday[]): C[] {
  return cutoffs.filter((c) => !isWorkingDay(c.payDay, restDays, holidays));
}

export function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days;
}

// What the cutoff holds, day by day. A holiday on a rest day is still listed,
// but only holidays on working days take a working day away. A special working
// day is an ordinary working day.
export function cutoffDays(start: string, end: string, restDays: number[], holidays: Holiday[]) {
  const byDate = new Map(holidays.map((h) => [h.date, h]));
  const days = eachDay(start, end).map((date) => {
    const holiday = byDate.get(date);
    const rest = restDays.includes(toDate(date).getUTCDay());
    const kind: "work" | "rest" | "holiday" =
      holiday && holiday.kind !== "special_working" ? "holiday" : rest ? "rest" : "work";
    return { date, kind, rest, holiday: holiday ?? null };
  });
  return {
    days,
    workingDays: days.filter((d) => d.kind === "work").length,
    holidays: days.filter((d) => d.kind === "holiday").map((d) => d.holiday!),
  };
}

export type DayTile = {
  date: string;
  kind: "work" | "rest" | "holiday";
  today: boolean;
  /** Working days only: employees with attendance entered that day. */
  entered: number | null;
  /** A working day where everyone has attendance entered. Never a day still to come. */
  done: boolean;
  /** A working day after today that already has attendance (Fill in present days
   *  fills the whole cutoff). It hasn't happened, so it still needs checking. */
  ahead: boolean;
  /** What the tile says on hover: "October 27 · 31 of 38 entered". */
  label: string;
};

// The day strip on the cutoff pages (DES-10): each day of the cutoff, what kind
// of day it is, and how many of `headcount` employees have attendance entered.
export function dayTiles(
  days: ReturnType<typeof cutoffDays>["days"],
  today: string,
  /** Null: the schedule only, for an account that can't see attendance (DES-10). */
  entered: Map<string, number> | null,
  headcount: number,
): DayTile[] {
  return days.map((d) => {
    const count = d.kind === "work" && entered ? (entered.get(d.date) ?? 0) : null;
    const ahead = count !== null && count > 0 && d.date > today;
    const what =
      d.holiday && d.kind === "holiday"
        ? d.holiday.name
        : d.kind === "rest"
          ? "Rest day"
          : count === null
            ? null
            : `${count} of ${headcount} ${ahead ? "filled ahead" : "entered"}`;
    return {
      date: d.date,
      kind: d.kind,
      today: d.date === today,
      entered: count,
      done: !ahead && count !== null && headcount > 0 && count >= headcount,
      ahead,
      label: what ? `${formatFullDayMonth(d.date)} · ${what}` : formatFullDayMonth(d.date),
    };
  });
}

/**
 * Working days that have passed with nobody's attendance entered (DES-10).
 * With nobody expected to attend, no day is missing attendance.
 */
export const emptyWorkDays = (tiles: DayTile[], today: string, headcount: number) =>
  headcount > 0 ? tiles.filter((t) => t.kind === "work" && passed(t.date, today) && t.entered === 0).length : 0;

/** Employees with attendance entered on each day, counting only `ids`. */
export function enteredByDay(days: Map<string, { work_date: string }[]>, ids: string[]) {
  const entered = new Map<string, number>();
  for (const id of ids) {
    for (const d of days.get(id) ?? []) entered.set(d.work_date, (entered.get(d.work_date) ?? 0) + 1);
  }
  return entered;
}

// Longest a cutoff may cover, counting both ends, and how long after its end the
// pay day may fall (Labor Code Art. 103, PAY-3, PAY-18). The database checks the same limits.
export const MAX_CUTOFF_DAYS = 16;
export const MAX_PAY_DELAY_DAYS = 16;
// Most days from one pay day to the next cutoff's (Labor Code Art. 103, PAY-18).
export const MAX_PAY_INTERVAL_DAYS = 16;

/** A month's first cutoff or its second cutoff (contribution-split ticket 02). */
export type CutoffHalf = "first" | "month_end";
/** `payMonth` is the month's first day, like 2026-11-01. */
export type CutoffDates = { periodStart: string; periodEnd: string; payDay: string; payMonth: string; half: CutoffHalf };
export type OtherCutoff = { id: string; periodStart: string; periodEnd: string; payDay: string; payMonth: string; half: CutoffHalf };

/**
 * What the form fills in from the dates: the period end's month, and first when the period starts by the 15th.
 * Before the end is picked it predicts the start's month, as both halves usually end in it.
 */
export function suggestedHalf(periodStart: string, periodEnd?: string): { payMonth: string; half: CutoffHalf } {
  return { payMonth: `${(periodEnd || periodStart).slice(0, 7)}-01`, half: Number(periodStart.slice(8)) <= 15 ? "first" : "month_end" };
}

export const HALF_LABEL: Record<CutoffHalf, string> = { first: "First cutoff", month_end: "Second cutoff (month-end)" };
export type CutoffCheck = {
  errors: Partial<Record<keyof CutoffDates, string>>;
  warning: string | null;
};

const daysBetween = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY);

// Days since the previous cutoff that no cutoff covers. Attendance on them
// would never be paid, so the admin is warned, not stopped.
export function cutoffGap(periodStart: string, others: OtherCutoff[]): string | null {
  const before = others.filter((o) => o.periodEnd < periodStart).sort((a, b) => (a.periodEnd < b.periodEnd ? 1 : -1))[0];
  if (!before) return null;
  const first = addDays(before.periodEnd, 1);
  if (first >= periodStart) return null;
  const last = addDays(periodStart, -1);
  return first === last ? `${formatDayMonth(first)} isn't in any cutoff.` : `${formatDayRange(first, last)} aren't in any cutoff.`;
}

// The pay days this cutoff's pay day must stay within 16 days of (PAY-18): the
// cutoff ending the day before it starts, and the one starting the day after it
// ends. Across a gap there's no neighbour, so no limit on that side.
export function payDayLimits(periodStart: string, periodEnd: string, others: OtherCutoff[]) {
  const before = others.find((o) => o.periodEnd === addDays(periodStart, -1));
  const after = others.find((o) => o.periodStart === addDays(periodEnd, 1));
  return {
    before: before && { payDay: before.payDay, latest: addDays(before.payDay, MAX_PAY_INTERVAL_DAYS) },
    after: after && { payDay: after.payDay, earliest: addDays(after.payDay, -MAX_PAY_INTERVAL_DAYS) },
  };
}

// Every rule a new or changed cutoff's dates must pass (PAY-3, PAY-18), each
// error under the field it belongs to. `others` are the other active cutoffs;
// leave the cutoff being changed out of it.
export function checkCutoff(
  dates: CutoffDates,
  context: { restDays: number[]; holidays: Holiday[]; others: OtherCutoff[] },
): CutoffCheck {
  const { periodStart, periodEnd, payDay, payMonth, half } = dates;
  const errors: CutoffCheck["errors"] = {};
  const month = formatMonthYear(payMonth);
  const sameMonth = context.others.filter((o) => o.payMonth === payMonth);

  if (periodEnd < periodStart) errors.periodEnd = "The period end can't be before the period start.";
  else if (daysBetween(periodStart, periodEnd) + 1 > MAX_CUTOFF_DAYS) errors.periodEnd = `A cutoff can't be longer than ${MAX_CUTOFF_DAYS} days (Labor Code Art. 103).`;
  else {
    const clash = context.others.find((o) => o.periodStart <= periodEnd && periodStart <= o.periodEnd);
    if (clash) {
      const field = clash.periodStart <= periodStart && periodStart <= clash.periodEnd ? "periodStart" : "periodEnd";
      errors[field] = "Those dates overlap another cutoff.";
    }
  }

  if (payDay < periodEnd) errors.payDay = "The pay day can't be before the period end.";
  else if (daysBetween(periodEnd, payDay) > MAX_PAY_DELAY_DAYS) errors.payDay = `The pay day must be within ${MAX_PAY_DELAY_DAYS} days of the period end.`;
  else if (!isWorkingDay(payDay, context.restDays, context.holidays)) {
    const holiday = context.holidays.find((h) => h.date === payDay);
    errors.payDay = `${formatDayMonth(payDay)} is ${holiday ? holiday.name : `a ${formatWeekday(payDay)} rest day`}. Choose a working day.`;
  } else {
    const { before, after } = payDayLimits(periodStart, periodEnd, context.others);
    if (before && payDay > before.latest) {
      errors.payDay = `The pay day can't be more than ${MAX_PAY_INTERVAL_DAYS} days after the last one, ${formatFullDayMonth(before.payDay)}. Choose ${formatFullDayMonth(before.latest)} or earlier.`;
    } else if (after && payDay < after.earliest) {
      errors.payDay = `The next cutoff is paid ${formatFullDayMonth(after.payDay)}, more than ${MAX_PAY_INTERVAL_DAYS} days after this pay day. Choose a pay day from ${formatFullDayMonth(after.earliest)}.`;
    }
  }

  // One of each per month, the first ending before the month end starts (PAY-3).
  // Only once the dates themselves pass, so an overlap isn't reported twice.
  const twin = sameMonth.find((o) => o.half === half);
  const other = sameMonth.find((o) => o.half !== half);
  if (errors.periodStart || errors.periodEnd) return { errors, warning: null };
  if (twin) errors.half = `${month} already has a ${HALF_LABEL[half].toLowerCase()}, ${formatDayRange(twin.periodStart, twin.periodEnd)}.`;
  else if (other && half === "first" && periodEnd >= other.periodStart) {
    errors.periodEnd = `A first cutoff has to end before ${month}'s second cutoff starts on ${formatDayMonth(other.periodStart)}.`;
  } else if (other && half === "month_end" && periodStart <= other.periodEnd) {
    errors.periodStart = `A second cutoff has to start after ${month}'s first cutoff ends on ${formatDayMonth(other.periodEnd)}.`;
  }

  const warnings = [
    errors.periodStart || errors.periodEnd ? null : cutoffGap(periodStart, context.others),
    !errors.half && half === "month_end" && !other ? `${month} has no first cutoff, so this cutoff takes all of its SSS, PhilHealth and Pag-IBIG.` : null,
  ].filter(Boolean);
  return { errors, warning: warnings.length ? warnings.join(" ") : null };
}

/** The cutoff Payroll and Attendance open on: the one containing today, else
 * the next upcoming one, else the most recent past one. `cutoffs` is sorted by
 * period start. */
export function pickCurrentCutoff<T extends { period_start: string; period_end: string }>(cutoffs: T[], today: string): T | undefined {
  return (
    cutoffs.find((c) => c.period_start <= today && today <= c.period_end) ??
    cutoffs.find((c) => c.period_start > today) ??
    cutoffs.at(-1)
  );
}

/** The cutoff switcher's entries: each cutoff's label, start date and whether it is past, current or upcoming. */
export function cutoffOptions(cutoffs: { id: string; period_start: string; period_end: string }[], today: string) {
  return cutoffs.map((o) => ({
    id: o.id,
    label: formatPeriod(o.period_start, o.period_end),
    start: o.period_start, // the dropdown groups cutoffs by this month
    when: o.period_start <= today && today <= o.period_end ? ("current" as const) : o.period_start > today ? ("upcoming" as const) : ("past" as const),
  }));
}

/**
 * The cutoff with the same mark last month (deductions-and-totals ticket 11):
 * first with first, month end with month end. Second cutoffs take the
 * contributions, so a first cutoff is never compared with a month end.
 */
export function sameHalfLastMonth<T extends { pay_month: string; half: CutoffHalf }>(cutoff: { pay_month: string; half: CutoffHalf }, cutoffs: T[]): T | null {
  const month = toDate(cutoff.pay_month);
  month.setUTCMonth(month.getUTCMonth() - 1);
  const last = toIso(month);
  return cutoffs.find((c) => c.pay_month === last && c.half === cutoff.half) ?? null;
}

const RUN_STEPS = ["open", "in_review", "approved", "locked"] as const;
type RunStatus = (typeof RUN_STEPS)[number];
type RunEvent = { from_status: RunStatus; to_status: RunStatus; actor: string | null; created_at: string };

/**
 * The approval workflow's four steps (deductions-and-totals ticket 12). A
 * finished step carries the event that finished it, the latest one, so after a
 * send-back it shows the latest pass. `events` is newest first.
 */
export function runSteps<E extends RunEvent>(status: RunStatus, events: E[]) {
  const at = RUN_STEPS.indexOf(status);
  return RUN_STEPS.map((step, i) => ({
    step,
    state: i < at ? ("done" as const) : i === at ? ("current" as const) : ("later" as const),
    finishedBy: i < at ? (events.find((e) => e.from_status === step && e.to_status === RUN_STEPS[i + 1]) ?? null) : null,
  }));
}

/** One move of a run in plain words, for Workflow approval history. `back` marks a move to an earlier status. */
export function runMove(from: RunStatus, to: RunStatus) {
  const back = RUN_STEPS.indexOf(to) < RUN_STEPS.indexOf(from);
  const text = to === "open" ? "Sent back to Open"
    : to === "in_review" ? (back ? "Approval undone" : "Sent for review")
    : to === "approved" ? "Approved" : "Locked";
  return { text, back };
}
