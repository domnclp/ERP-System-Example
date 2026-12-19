import { cutoffDays, type Holiday } from "./cutoffs";

// What a day of attendance means for pay (ATT-5, PAY-12). Pure: callers pass rows.
//
// PAY-13 (settled 2026-11-11):
// - Late counts from the start time, but only when the arrival is past the
//   grace period: 08:14 is on time, 08:16 is 16 minutes late.
// - Undertime is the minutes left before the end time.
// - An excused day (an attendance override) has no late or undertime.
// - A half day counts 0.5, with lateness measured from its shift start.
// - Night minutes are the time worked between 22:00 and 06:00, the next
//   morning included (PAY-11); the payslip pays only those inside approved overtime.
// - A next-day time out (ATT-6) is read as 24 hours later, so it has no undertime.
// - A field day (ATT-6) has one time in and one time out and no meal break. It
//   has no late; its undertime is the time short of the schedule's paid minutes
//   (half of them on a half day), to the minute.
// - A day marked Holiday is paid as holiday pay by the payslip, not here
//   (contribution-split ticket 05).

/**
 * The work day as two sessions (ATT-7): start is the morning's start and end the
 * afternoon's end. Neither the lunch between the sessions nor the short breaks are part of the paid hours (ATT-7).
 */
export type WorkDay = {
  start: string;
  morningEnd: string;
  afternoonStart: string;
  end: string;
  breaks: { start: string; end: string }[];
  graceMinutes: number;
};

export type AttendanceStatus = "present" | "half_day" | "absent" | "leave" | "sick_leave" | "paternity_leave" | "solo_parent_leave" | "special_leave_women" | "vawc_leave" | "maternity_leave_allocation" | "maternity_leave" | "holiday" | "rest_day";

// Nobody enters or decides their own attendance (ACC-3). The database raises the same sentence.
export const OWN_ATTENDANCE = "You can't enter or decide your own attendance. Ask another admin with Attendance access.";

// Every leave kind (PAY-9). A kind is paid one day ("day") or ₱0 ("none"), and
// counted on the payslip under `days`, which saved payslips keep. No kind is
// an absence, so none cancels a holiday (PAY-17). A statutory kind (PAY-27) is
// checked by the database against who qualifies, and its payslip line shows
// only when it has days. A period kind is written by a period on the employee
// page, never picked on the sheet, and makes no day request.
type LeaveKind = { label: string; pay: "day" | "none"; days: `${string}Days`; statutory?: true; period?: true };
export const LEAVE_KINDS = {
  leave: { label: "Service incentive leave", pay: "day", days: "leaveDays" },
  sick_leave: { label: "Sick leave", pay: "day", days: "sickLeaveDays" },
  paternity_leave: { label: "Paternity leave", pay: "day", days: "paternityLeaveDays", statutory: true },
  solo_parent_leave: { label: "Solo parent leave", pay: "day", days: "soloParentLeaveDays", statutory: true },
  // RA 9710 Sec. 18: up to 2 months from the leave's first day.
  special_leave_women: { label: "Special leave for women", pay: "day", days: "specialLeaveDays", statutory: true },
  // RA 9262 Sec. 43. Confidential by law (Sec. 44): never shown by any other name.
  vawc_leave: { label: "Confidential leave", pay: "day", days: "confidentialLeaveDays", statutory: true },
  // RA 11210 Sec. 6: up to 7 of the mother's days, given to the father or a caregiver.
  // IRR Rule VIII: leave with pay from their own employer (Super Admin, 2026-12-15).
  maternity_leave_allocation: { label: "Maternity leave allocation", pay: "day", days: "allocationDays", statutory: true },
  // RA 11210: her pay comes from the maternity benefit advance, so each day pays ₱0.
  maternity_leave: { label: "Maternity leave", pay: "none", days: "maternityLeaveDays", statutory: true, period: true },
} as const satisfies Partial<Record<AttendanceStatus, LeaveKind>>;
export type LeaveStatus = keyof typeof LEAVE_KINDS;
export const LEAVE_STATUSES = Object.keys(LEAVE_KINDS) as LeaveStatus[];
export const isLeave = (s: string | null | undefined): s is LeaveStatus => !!s && Object.hasOwn(LEAVE_KINDS, s);
// A leave kind picked on the sheet: it makes a day request.
type PickedLeave = { [S in LeaveStatus]: (typeof LEAVE_KINDS)[S] extends { period: true } ? never : S }[LeaveStatus];
export const isPickedLeave = (s: string | null | undefined): s is PickedLeave => isLeave(s) && !("period" in LEAVE_KINDS[s]);
// Each status as the sheet and the time record print it; Confidential leave keeps its name (PAY-27).
export const STATUS_LABEL: Record<AttendanceStatus, string> = { present: "Present", half_day: "Half day", absent: "Absent", ...Object.fromEntries(LEAVE_STATUSES.map((s) => [s, LEAVE_KINDS[s].label])) as Record<LeaveStatus, string>, holiday: "Holiday", rest_day: "Rest day" };
// The payslip's day count field of each kind, in payslip order.
export type LeaveDays = (typeof LEAVE_KINDS)[LeaveStatus]["days"];
export const LEAVE_LINES = LEAVE_STATUSES.map((status) => {
  const k: LeaveKind = LEAVE_KINDS[status];
  return { status, label: k.label, days: k.days as LeaveDays, paid: k.pay === "day", statutory: Boolean(k.statutory) };
});

export type AttendanceEntry = {
  date: string;
  status: AttendanceStatus;
  timeIn: string | null;
  timeOut: string | null;
  /** The day's two sessions; without them, timeIn and timeOut are split at the lunch break. */
  sessions?: SessionTimes;
  excused: boolean;
  lateWaived?: boolean;
  undertimeWaived?: boolean;
  dayOffDecided?: boolean;
  /** Marked checked on the sheet (ATT-8): it no longer needs a look. */
  checked?: boolean;
  /** Its undertime was approved or not approved (PAY-13); pending undertime needs a look. */
  undertimeDecided?: boolean;
};

/** A saved attendance day. A day read only to look back from a holiday has just its date and status. */
export type SavedRow = SessionRow & {
  work_date: string;
  status: AttendanceStatus;
  excused?: boolean;
  late_decision?: string | null;
  undertime_decision?: string | null;
  day_decision?: string | null;
  checked_at?: string | null;
};

// The one place a saved day is read (ATT-5, ATT-9). The Attendance page, the
// sheet, Needs attention and payroll all start here, so they agree.
// - entry: with the waivers and decisions applied; what the rules and payroll use.
// - before: with none of them, so the sheet's requests show the minutes before a waiver.
// - overtimeIn, overtimeOut: the times overtime counts from. A day missing any session time
//   has none (only Present days count overtime), so no overtime request shows
//   until the time is entered. A field day needs its time in and time out.
export function savedDay(d: SavedRow) {
  const { sessions, timeIn, timeOut } = timesFromRow(d);
  const before: AttendanceEntry = { date: d.work_date, status: d.status, sessions, timeIn, timeOut, excused: false };
  const entry: AttendanceEntry = {
    ...before,
    excused: d.excused ?? false,
    lateWaived: d.late_decision === "waived",
    undertimeWaived: d.undertime_decision === "waived",
    dayOffDecided: Boolean(d.day_decision),
    checked: Boolean(d.checked_at),
    undertimeDecided: Boolean(d.undertime_decision),
  };
  const whole = (sessions.fieldDay ? [sessions.morningIn, sessions.afternoonOut] : [sessions.morningIn, sessions.morningOut, sessions.afternoonIn, sessions.afternoonOut]).every(Boolean);
  return { entry, before, sessions, overtimeIn: whole ? timeIn : null, overtimeOut: whole ? timeOut : null };
}

// "08:05" or "08:05:00" → minutes after midnight.
export function minutesOf(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/**
 * A day's two sessions as typed or saved, "" for a time not given. nextDay: the afternoon time out is after midnight (ATT-6).
 * fieldDay: a field day (ATT-6), its time in in morningIn and its time out in afternoonOut, the middle two empty.
 */
export type SessionTimes = { morningIn: string; morningOut: string; afternoonIn: string; afternoonOut: string; nextDay?: boolean; fieldDay?: boolean };

// A time out's minutes after the day's midnight: a next-day time out is 24 hours later.
export const outMinutes = (time: string, nextDay = false) => minutesOf(time) + (nextDay ? 24 * 60 : 0);

/** The work day from the payroll settings row (times come as "HH:MM:SS"). */
export function workDayOf(s: {
  work_start: string; morning_end: string; afternoon_start: string; work_end: string;
  morning_break_start: string; morning_break_end: string; afternoon_break_start: string; afternoon_break_end: string;
  grace_minutes: number;
}): WorkDay {
  const t = (x: string) => x.slice(0, 5);
  return {
    start: t(s.work_start),
    morningEnd: t(s.morning_end),
    afternoonStart: t(s.afternoon_start),
    end: t(s.work_end),
    breaks: [
      { start: t(s.morning_break_start), end: t(s.morning_break_end) },
      { start: t(s.afternoon_break_start), end: t(s.afternoon_break_end) },
    ],
    graceMinutes: s.grace_minutes,
  };
}

/** Both sessions less the short breaks: what the daily rate pays for (8 hours on the real schedule). */
export function paidMinutes(work: WorkDay) {
  const length = (from: string, to: string) => minutesOf(to) - minutesOf(from);
  return length(work.start, work.morningEnd) + length(work.afternoonStart, work.end) - work.breaks.reduce((n, b) => n + length(b.start, b.end), 0);
}

export function formatMinutes(total: number) {
  if (!total) return "0m";
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

type SessionRow = { morning_in?: string | null; morning_out?: string | null; afternoon_in?: string | null; afternoon_out?: string | null; ends_next_day?: boolean; field_day?: boolean };

/** A saved row's session times, "" for a time not given; undefined for a row read without them. */
export function sessionsFromRow(d: SessionRow): SessionTimes | undefined {
  if (d.morning_in === undefined) return undefined;
  const t = (x: string | null | undefined) => x?.slice(0, 5) ?? "";
  return { morningIn: t(d.morning_in), morningOut: t(d.morning_out), afternoonIn: t(d.afternoon_in), afternoonOut: t(d.afternoon_out), nextDay: Boolean(d.ends_next_day && d.afternoon_out), ...(d.field_day ? { fieldDay: true } : {}) };
}

/**
 * A day picked by hand's first time in and last time out, "" where one is missing
 * (ATT-6). Present is the whole day, so it needs both sessions; a half day is the
 * session with times. A day without work has none.
 */
export function pickedTimes(status: string, t: SessionTimes) {
  if (t.fieldDay) return status === "present" || status === "half_day" ? { timeIn: t.morningIn, timeOut: t.afternoonOut } : { timeIn: "", timeOut: "" };
  if (status === "present")
    return { timeIn: t.morningIn && t.afternoonIn ? t.morningIn : "", timeOut: t.morningOut && t.afternoonOut ? t.afternoonOut : "" };
  if (status === "half_day") return t.morningIn || t.morningOut ? { timeIn: t.morningIn, timeOut: t.morningOut } : { timeIn: t.afternoonIn, timeOut: t.afternoonOut };
  return { timeIn: "", timeOut: "" };
}

/** A saved row's sessions, with its first time in and last time out (a missing end stays null). */
export function timesFromRow(d: SessionRow & { status: AttendanceStatus }) {
  const sessions = sessionsFromRow(d) ?? { morningIn: "", morningOut: "", afternoonIn: "", afternoonOut: "" };
  const t = pickedTimes(d.status, sessions);
  return { sessions, timeIn: t.timeIn || null, timeOut: t.timeOut || null };
}

/**
 * A day's sessions: its own, or one time in and out split at the lunch break,
 * the way the database splits a day saved without sessions.
 */
export function sessionsOf(e: Pick<AttendanceEntry, "status" | "timeIn" | "timeOut" | "sessions">, work: WorkDay): SessionTimes {
  if (e.sessions) return e.sessions;
  const ti = e.timeIn?.slice(0, 5) ?? "";
  const to = e.timeOut?.slice(0, 5) ?? "";
  const none = { morningIn: "", morningOut: "", afternoonIn: "", afternoonOut: "" };
  if (!ti && !to) return none;
  const morning = { ...none, morningIn: ti, morningOut: to };
  const afternoon = { ...none, afternoonIn: ti, afternoonOut: to };
  // A time inside the lunch hour goes to the session it can belong to (attendance_split_kind).
  if (e.status === "half_day") return !ti || ti < work.morningEnd ? morning : afternoon;
  if (to && to < work.afternoonStart) return morning;
  if (ti && ti >= work.morningEnd) return afternoon;
  return { morningIn: ti, morningOut: work.morningEnd, afternoonIn: work.afternoonStart, afternoonOut: to };
}

/**
 * Late and undertime in each session worked (ATT-7): late is the minutes after
 * the session's start once past the grace period, counted from the start;
 * undertime is the time left before its end. Both leave out any short break
 * they cover. A session not worked adds nothing: the half day covers it.
 * A field day has no late, and its undertime is the time short of the paid
 * minutes, half of them on a half day (ATT-6, PAY-13).
 */
export function sessionMinutes(t: SessionTimes, work: WorkDay, halfDay = false) {
  if (t.fieldDay) {
    const expected = Math.floor(paidMinutes(work) / (halfDay ? 2 : 1));
    const worked = t.morningIn && t.afternoonOut ? outMinutes(t.afternoonOut, t.nextDay) - minutesOf(t.morningIn) : expected;
    return { late: 0, undertime: Math.max(0, expected - worked) };
  }
  const onBreak = (from: number, to: number) =>
    work.breaks.reduce((n, b) => n + Math.max(0, Math.min(to, minutesOf(b.end)) - Math.max(from, minutesOf(b.start))), 0);
  let late = 0;
  let undertime = 0;
  for (const [timeIn, timeOut, start, end, nextDay] of [
    [t.morningIn, t.morningOut, work.start, work.morningEnd, false],
    [t.afternoonIn, t.afternoonOut, work.afternoonStart, work.end, t.nextDay],
  ] as const) {
    const from = minutesOf(start);
    const to = minutesOf(end);
    if (timeIn && minutesOf(timeIn) > from + work.graceMinutes) late += minutesOf(timeIn) - from - onBreak(from, minutesOf(timeIn));
    if (timeOut && outMinutes(timeOut, nextDay) < to) undertime += to - minutesOf(timeOut) - onBreak(minutesOf(timeOut), to);
  }
  return { late, undertime };
}

export function dayResult(entry: AttendanceEntry, work: WorkDay) {
  const result = { paidDays: 0, leaveDays: 0, lateMinutes: 0, undertimeMinutes: 0, nightMinutes: 0, missingTime: false };
  if (isLeave(entry.status)) return LEAVE_KINDS[entry.status].pay === "day" ? { ...result, leaveDays: 1 } : result;
  if (entry.status === "absent" || entry.status === "holiday" || entry.status === "rest_day") return result;
  result.nightMinutes = nightMinutes(entry.timeIn, entry.timeOut, entry.timeOut === entry.sessions?.afternoonOut && entry.sessions?.nextDay);
  const halfDay = entry.status === "half_day";
  result.paidDays = halfDay ? 0.5 : 1;
  result.missingTime = !halfDay && (!entry.timeIn || !entry.timeOut);
  if (entry.excused) return result;

  const short = sessionMinutes(sessionsOf(entry, work), work, halfDay);
  if (!entry.lateWaived) result.lateMinutes = short.late;
  if (!entry.undertimeWaived) result.undertimeMinutes = short.undertime;
  return result;
}

/**
 * A worked field day's regular minutes (ATT-6, D11, D12): the first min(worked,
 * expected) from the time in, split at midnight into the day's own date and the
 * next, each with its night minutes. Null on any other day.
 */
export function fieldRegular(entry: AttendanceEntry, work: WorkDay) {
  const t = entry.sessions;
  if (!t?.fieldDay || !t.morningIn || !t.afternoonOut || (entry.status !== "present" && entry.status !== "half_day")) return null;
  const start = minutesOf(t.morningIn);
  const end = Math.min(outMinutes(t.afternoonOut, t.nextDay), start + Math.floor(paidMinutes(work) / (entry.status === "half_day" ? 2 : 1)));
  const midnight = 24 * 60;
  const ownEnd = Math.min(end, midnight);
  return {
    own: { minutes: Math.max(0, ownEnd - start), night: nightBetween(start, ownEnd) },
    next: { minutes: Math.max(0, end - midnight), night: nightBetween(midnight, end) },
  };
}

// Minutes from time in to time out that fall between 22:00 and 06:00, across midnight.
function nightMinutes(timeIn: string | null, timeOut: string | null, nextDay = false) {
  return timeIn && timeOut ? nightBetween(minutesOf(timeIn), outMinutes(timeOut, nextDay)) : 0;
}

/** Night minutes (22:00–06:00) between two minutes after the day's midnight, the next morning included. */
export function nightBetween(a: number, b: number) {
  const overlap = (from: number, to: number) => Math.max(0, Math.min(b, to) - Math.max(a, from));
  return overlap(0, 6 * 60) + overlap(22 * 60, 30 * 60);
}

export type CutoffSummary = {
  daysWorked: number;
  halfDays: number;
  leaveDays: number;
  absentDays: number;
  lateMinutes: number;
  undertimeMinutes: number;
  /** Present days missing a time in or time out, not marked checked. */
  missingTimes: number;
  /** Entries on a rest day or holiday, for review, not marked checked. */
  onDaysOff: number;
  /** Days with undertime nobody has approved or not approved yet (PAY-13). */
  undertimeToDecide: number;
};

// One employee's attendance over a cutoff.
export function summarizeCutoff(
  period: { start: string; end: string },
  entries: AttendanceEntry[],
  work: WorkDay,
  restDays: number[],
  holidays: Holiday[],
): CutoffSummary {
  const byDate = new Map(entries.map((e) => [e.date, e]));
  const { days } = cutoffDays(period.start, period.end, restDays, holidays);
  const s: CutoffSummary = {
    daysWorked: 0, halfDays: 0, leaveDays: 0, absentDays: 0,
    lateMinutes: 0, undertimeMinutes: 0, missingTimes: 0, onDaysOff: 0, undertimeToDecide: 0,
  };
  for (const day of days) {
    const entry = byDate.get(day.date);
    if (!entry) continue;
    if (day.kind !== "work" && (entry.status === "present" || entry.status === "half_day") && !(entry.dayOffDecided ?? entry.checked)) s.onDaysOff++;
    const r = dayResult(entry, work);
    if (entry.status === "present") s.daysWorked++;
    if (entry.status === "half_day") s.halfDays++;
    if (entry.status === "absent") s.absentDays++;
    s.leaveDays += r.leaveDays;
    s.lateMinutes += r.lateMinutes;
    s.undertimeMinutes += r.undertimeMinutes;
    if (r.missingTime && !entry.checked) s.missingTimes++;
    if (r.undertimeMinutes && !entry.undertimeDecided) s.undertimeToDecide++;
  }
  return s;
}

const STATUS_ORDER: AttendanceStatus[] = ["present", "half_day", "absent", ...LEAVE_STATUSES, "holiday"];
const SHORT_KIND: Record<Holiday["kind"], string> = { regular: "regular", special_non_working: "special", special_working: "special working" };

// What one day of the attendance sheet offers (ATT-6, PAY-9, PAY-17):
// - Holiday only on a regular holiday, and never Absent there.
// - Leave only on working days.
// - A rest day (a Sunday, holiday or not) never offers Absent; its empty
//   choice reads "Rest day", saves nothing and pays nothing.
// - A special non-working day never offers Absent, so staying home never costs
//   the next regular holiday's pay; its empty choice reads "Not worked".
// - A saved status always stays a choice, and the empty choice stays too, so
//   a day entered by mistake can be cleared ("No entry yet" on any other day).
// `empty` is null only when an automatic holiday fills the day.
export function dayChoices(d: {
  kind: "work" | "rest" | "holiday";
  rest: boolean;
  holiday: Holiday | null;
  saved: AttendanceStatus | null;
  auto: boolean;
}) {
  const restDay = d.rest && d.kind !== "work";
  const regular = d.kind === "holiday" && d.holiday?.kind === "regular";
  const special = d.kind === "holiday" && !regular;
  const offered = (s: AttendanceStatus) =>
    s === d.saved ||
    (s === "holiday" ? regular : isLeave(s) ? isPickedLeave(s) && d.kind === "work" : s === "absent" ? d.kind === "work" : true);
  return {
    choices: d.saved === "rest_day" ? ["rest_day" as const, ...STATUS_ORDER.filter(offered)] : STATUS_ORDER.filter(offered),
    empty: d.auto || d.saved === "rest_day" ? null : restDay ? "Rest day" : special ? "Not worked" : "No entry yet",
    label: d.holiday ? (restDay ? `Rest day · ${d.holiday.name} (${SHORT_KIND[d.holiday.kind]})` : d.holiday.name) : restDay ? "Rest day" : null,
  };
}

// Why one employee's attendance needs a look, as the Attendance page and the
// review dialog both show it. Empty working days aren't here: they're absences
// waiting for a decision, counted with the requests (ATT-6).
export function attendanceFlags(s: CutoffSummary) {
  return [
    s.missingTimes ? `${s.missingTimes} missing ${s.missingTimes === 1 ? "time" : "times"}` : null,
    s.onDaysOff ? `${s.onDaysOff} on rest days or holidays` : null,
    s.undertimeToDecide ? `${s.undertimeToDecide} undertime to decide` : null,
  ].filter((f): f is string => Boolean(f));
}

// What one day of the sheet needs before review, by the same rules as
// summarizeCutoff, worked out from what's on screen so it clears once fixed.
// An unsaved automatic holiday (PAY-17) needs nothing, and nor does a saved
// day marked checked while it's shown as saved (ATT-8). Rest day or holiday work that's been
// decided (ATT-9) isn't flagged as entered on a rest day or holiday either.
export function dayLook(
  d: { work: boolean; active: boolean; autoHoliday: boolean; past: boolean; checked?: boolean; dayOffDecided?: boolean },
  v: { status: string; timeIn: string; timeOut: string },
) {
  const look = { reasons: [] as string[], status: false, timeIn: false, timeOut: false };
  if (d.checked && v.status) return null;
  if (v.status && !d.work && !(d.autoHoliday && v.status === "holiday") && !d.dayOffDecided) {
    look.reasons.push("Entered on a rest day or holiday");
    look.status = true;
  }
  if (v.status === "present") {
    look.timeIn = !v.timeIn;
    look.timeOut = !v.timeOut;
    const missing = [look.timeIn && "in", look.timeOut && "out"].filter(Boolean).join(" and ");
    if (missing) look.reasons.push(`Missing time ${missing}`);
  }
  return look.reasons.length ? look : null;
}
