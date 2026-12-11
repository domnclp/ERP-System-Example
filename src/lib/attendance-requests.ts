import { isPickedLeave, minutesOf, nightBetween, outMinutes, type AttendanceStatus, type WorkDay } from "./attendance";
import { addDays } from "./cutoffs";

export function dayRequestKind(status: AttendanceStatus, dayOff = false) {
  if (dayOff && (status === "present" || status === "half_day")) return "day_off_work";
  return status === "half_day" || status === "absent" || isPickedLeave(status) ? status : null;
}

export function isDayRequestWaiting(status: AttendanceStatus, decision: string | null, dayOff = false, decidedDayOff: boolean | null = null) {
  const kind = dayRequestKind(status, dayOff);
  return kind !== null && (decision === null || (decidedDayOff !== null && decidedDayOff !== (kind === "day_off_work")));
}

// Overtime is the time worked outside the schedule, to the minute (PAY-11).
// Early minutes count from the time in once it is before the start less 30
// minutes; late minutes count from the end once the time out is 30 minutes past it.
// A next-day time out (ATT-6) is 24 hours later. A field day (ATT-6) counts
// every minute past time in + 480, with no cut-offs (D10).
const OVERTIME_CUTOFF = 30;
const FIELD_REGULAR = 8 * 60;
const DAY = 24 * 60;
type OvertimeDay = [status: AttendanceStatus, timeIn: string | null, timeOut: string | null, work: Pick<WorkDay, "start" | "end">, nextDay?: boolean, fieldDay?: boolean];

// The day's overtime as spans of minutes after its midnight, in time order:
// early, after the end, then after midnight.
function overtimeSpans(...[status, timeIn, timeOut, work, nextDay = false, fieldDay = false]: OvertimeDay) {
  if (status !== "present" || !timeIn || !timeOut) return [];
  const start = minutesOf(work.start);
  const end = minutesOf(work.end);
  const out = outMinutes(timeOut, nextDay);
  const spans: [number, number][] = [];
  if (fieldDay) {
    const from = minutesOf(timeIn) + FIELD_REGULAR;
    spans.push([from, Math.min(out, DAY)], [Math.max(from, DAY), out]);
    return spans.filter(([a, b]) => b > a);
  }
  if (start - minutesOf(timeIn) > OVERTIME_CUTOFF) spans.push([minutesOf(timeIn), start]);
  if (out - end >= OVERTIME_CUTOFF) spans.push([end, Math.min(out, DAY)], [DAY, out]);
  return spans.filter(([a, b]) => b > a);
}

export function overtimeMinutes(...day: OvertimeDay) {
  return overtimeSpans(...day).reduce((n, [a, b]) => n + b - a, 0);
}

/**
 * A day's approved minutes filling its overtime from the earliest minute, split
 * by the calendar date each part falls on, with its night minutes (PAY-11).
 * The payslip prices each part at its own date's rate.
 */
export function overtimeParts(date: string, approved: number, ...day: OvertimeDay) {
  let left = approved;
  const parts: { date: string; minutes: number; night: number }[] = [];
  for (const [a, b] of overtimeSpans(...day)) {
    const minutes = Math.min(b - a, left);
    if (!minutes) break;
    left -= minutes;
    parts.push({ date: a >= DAY ? addDays(date, 1) : date, minutes, night: nightBetween(a, a + minutes) });
  }
  // Approval never passes the count; anything over it stays on the day, with no night.
  if (left > 0) parts.push({ date, minutes: left, night: 0 });
  return parts;
}
