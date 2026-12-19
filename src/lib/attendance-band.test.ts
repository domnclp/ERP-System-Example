import { describe, expect, it } from "vitest";
import { bandDay, dailyTrend, dayAttendance, type BandCalendarDay, type BandEntry } from "./attendance-band";

const work = { start: "08:00", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [], graceMinutes: 15 };
const people = [
  { id: "a", status: "active", hireDate: null },
  { id: "b", status: "active", hireDate: null },
  { id: "c", status: "on_leave", hireDate: null },
  { id: "d", status: "active", hireDate: "2026-11-20" },
  { id: "e", status: "separated", hireDate: null },
];
// The arrival goes in the session it starts: before noon the morning, after it the afternoon.
const entry = (employee_id: string, work_date: string, status: BandEntry["status"], arrived: string | null = null): BandEntry => ({
  employee_id, work_date, status, morning_out: null, afternoon_out: null,
  morning_in: arrived && arrived < "12:00" ? arrived : null,
  afternoon_in: arrived && arrived >= "12:00" ? arrived : null,
});
const calendar: BandCalendarDay[] = [
  { date: "2026-11-01", kind: "rest", holiday: null },
  { date: "2026-11-02", kind: "work", holiday: null },
  { date: "2026-11-03", kind: "work", holiday: null },
];

describe("bandDay", () => {
  const period = { start: "2026-11-01", end: "2026-11-03" };
  it("shows today, the last working day, or the first working day", () => {
    expect(bandDay(period, calendar, "2026-11-02")).toEqual({ date: "2026-11-02", when: "today" });
    expect(bandDay(period, calendar, "2026-11-12")).toEqual({ date: "2026-11-03", when: "last" });
    expect(bandDay(period, calendar, "2026-10-20")).toEqual({ date: "2026-11-02", when: "upcoming" });
  });
});

describe("dayAttendance", () => {
  it("counts on time, late, absent and no entry among those expected, leaving leave out", () => {
    const day = calendar[1]!;
    const entries = [entry("a", day.date, "half_day", "13:15"), entry("b", day.date, "half_day", "08:16"), entry("c", day.date, "leave")];
    const r = dayAttendance(day, people, entries, work, "2026-11-02");
    expect([r.onTime, r.late, r.absent, r.noEntry, r.leave, r.counted]).toEqual([1, 1, 0, 0, 1, 2]);
    expect(r.passed).toBe(false);
  });

  it("counts a field day as on time whenever it starts (ATT-6)", () => {
    const day = calendar[1]!;
    const trip = { ...entry("a", day.date, "present", "14:00"), morning_in: "14:00", afternoon_in: null, afternoon_out: "22:00", field_day: true };
    expect(dayAttendance(day, people, [trip], work, "2026-11-02")).toMatchObject({ onTime: 1, late: 0 });
  });

  it("counts a passed day's gaps as absences (ATT-6), and rest day or holiday work", () => {
    expect(dayAttendance(calendar[1]!, people, [], work, "2026-11-12")).toMatchObject({ absent: 3, noEntry: 0, passed: true });
    expect(dayAttendance(calendar[1]!, people, [], work, calendar[1]!.date)).toMatchObject({ absent: 0, noEntry: 3, passed: false });
    expect(dayAttendance(calendar[0]!, people, [entry("a", "2026-11-01", "present", "08:00")], work, "2026-11-12")).toMatchObject({ dayOffWork: 1, noEntry: 0 });
  });
});

describe("dailyTrend", () => {
  it("lists every working day, counting those up to today as the day's attendance does", () => {
    const entries = [entry("a", "2026-11-02", "half_day", "13:00"), entry("b", "2026-11-02", "half_day", "13:16"), entry("a", "2026-11-03", "present", "08:10"), entry("b", "2026-11-03", "absent")];
    expect(dailyTrend(calendar, people, entries, work, "2026-11-02")).toEqual([
      { date: "2026-11-02", fig: { came: 2, onTime: 1, late: 1, absent: 0, noEntry: 1, counted: 3 } },
      { date: "2026-11-03", fig: null },
    ]);
    expect(dailyTrend(calendar, people, entries, work, "2026-11-12")[1]).toEqual({ date: "2026-11-03", fig: { came: 1, onTime: 1, late: 0, absent: 2, noEntry: 0, counted: 3 } });
  });
});
