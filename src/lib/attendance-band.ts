import { isLeave, sessionMinutes, timesFromRow, type AttendanceStatus, type WorkDay } from "./attendance";
import { expectedOn, passed } from "./cutoff-membership";

// The figures for the Attendance page's chart band (Super Admin, 2026-11-12):
// one day's attendance, and arrivals over the cutoff's working days.

export type BandPerson = { id: string; status: string; hireDate: string | null; separatedOn?: string | null };
export type BandEntry = {
  employee_id: string;
  work_date: string;
  status: AttendanceStatus;
  morning_in: string | null;
  morning_out: string | null;
  afternoon_in: string | null;
  afternoon_out: string | null;
  field_day?: boolean;
};
export type BandCalendarDay = { date: string; kind: "work" | "rest" | "holiday"; holiday: { name: string } | null };

/**
 * The day the first chart shows: today on the current cutoff, the last working
 * day on a past one, and the first working day on one that hasn't started.
 */
export function bandDay(period: { start: string; end: string }, calendar: BandCalendarDay[], today: string) {
  const working = calendar.filter((d) => d.kind === "work");
  if (today < period.start) return { date: working[0]?.date ?? period.start, when: "upcoming" as const };
  if (today <= period.end) return { date: today, when: "today" as const };
  return { date: working.at(-1)?.date ?? period.end, when: "last" as const };
}

/**
 * One day's attendance among the people expected. A half day counts as on time
 * or late by its time in; leave is left out of the count; a gap is "No entry
 * yet" until the day has passed, then an absence waiting for a decision (ATT-6).
 */
export function dayAttendance(day: BandCalendarDay, people: BandPerson[], entries: BandEntry[], work: WorkDay, today: string) {
  const expected = people.filter((p) => expectedOn(p, day.date));
  const byPerson = new Map(entries.filter((e) => e.work_date === day.date).map((e) => [e.employee_id, e]));
  const counts = { onTime: 0, late: 0, absent: 0, noEntry: 0, leave: 0, dayOffWork: 0 };
  for (const p of expected) {
    const e = byPerson.get(p.id);
    if (day.kind !== "work") {
      if (e && (e.status === "present" || e.status === "half_day")) counts.dayOffWork++;
      continue;
    }
    if (!e) counts[passed(day.date, today) ? "absent" : "noEntry"]++;
    else if (isLeave(e.status)) counts.leave++;
    else if (e.status === "absent") counts.absent++;
    else if (e.status === "present" || e.status === "half_day") {
      if (sessionMinutes(timesFromRow(e).sessions, work).late > 0) counts.late++;
      else counts.onTime++;
    }
  }
  return { ...counts, counted: expected.length - counts.leave, passed: passed(day.date, today) };
}

/**
 * Every working day of the cutoff. Days up to today are counted the same way as
 * the day's attendance: who came in on time or late, who was absent, and who has
 * no entry, among those expected. Days still to come have no figures (`fig` null).
 */
export function dailyTrend(calendar: BandCalendarDay[], people: BandPerson[], entries: BandEntry[], work: WorkDay, today: string) {
  return calendar
    .filter((d) => d.kind === "work")
    .map((d) => {
      if (d.date > today) return { date: d.date, fig: null };
      const c = dayAttendance(d, people, entries, work, today);
      return { date: d.date, fig: { came: c.onTime + c.late, onTime: c.onTime, late: c.late, absent: c.absent, noEntry: c.noEntry, counted: c.counted } };
    });
}
