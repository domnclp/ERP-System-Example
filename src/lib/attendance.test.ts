import { describe, expect, it } from "vitest";
import { attendanceFlags, dayChoices, pickedTimes, dayLook, dayResult, formatMinutes, savedDay, sessionsOf, summarizeCutoff, type AttendanceEntry } from "./attendance";
import { overtimeMinutes } from "./attendance-requests";

const work = { start: "08:00", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [], graceMinutes: 15 };
const present = (date: string, timeIn: string | null, timeOut: string | null, excused = false): AttendanceEntry => ({
  date, status: "present", timeIn, timeOut, excused,
});

describe("dayResult", () => {
  it("is on time within the grace period", () => {
    expect(dayResult(present("2026-10-16", "08:15", "17:00"), work).lateMinutes).toBe(0);
  });

  it("counts lateness from the start time once past the grace period", () => {
    expect(dayResult(present("2026-10-16", "08:16", "17:00"), work).lateMinutes).toBe(16);
    expect(dayResult(present("2026-10-16", "09:30:00", "17:00:00"), work).lateMinutes).toBe(90);
  });

  it("counts undertime before the end time", () => {
    expect(dayResult(present("2026-10-16", "08:00", "16:20"), work).undertimeMinutes).toBe(40);
    expect(dayResult(present("2026-10-16", "08:00", "18:30"), work).undertimeMinutes).toBe(0);
  });

  it.each([
    ["08:15", "12:00", 0],
    ["08:16", "12:00", 16],
    ["13:00", "17:00", 0],
    ["13:15", "17:00", 0],
    ["13:16", "17:00", 16],
  ])("counts half-day lateness for %s–%s", (timeIn, timeOut, lateMinutes) => {
    const entry = { ...present("d", timeIn, timeOut), status: "half_day" as const };
    expect(dayResult(entry, work)).toMatchObject({ paidDays: 0.5, lateMinutes, undertimeMinutes: 0 });
    expect(dayResult({ ...entry, lateWaived: true }, work).lateMinutes).toBe(0);
  });

  it("drops late and undertime on an excused day", () => {
    const r = dayResult(present("2026-10-16", "10:00", "15:00", true), work);
    expect(r).toMatchObject({ paidDays: 1, lateMinutes: 0, undertimeMinutes: 0 });
  });

  it("pays half a day for a half day, nothing for an absence, and a leave day for leave", () => {
    expect(dayResult({ ...present("d", null, null), status: "half_day" }, work).paidDays).toBe(0.5);
    expect(dayResult({ ...present("d", null, null), status: "absent" }, work).paidDays).toBe(0);
    expect(dayResult({ ...present("d", null, null), status: "leave" }, work)).toMatchObject({ paidDays: 0, leaveDays: 1 });
  });

  it("counts the minutes worked between 22:00 and 06:00 (PAY-11)", () => {
    expect(dayResult(present("d", "08:00", "23:00"), work).nightMinutes).toBe(60);
    expect(dayResult(present("d", "05:00", "17:00"), work).nightMinutes).toBe(60);
    expect(dayResult(present("d", "08:00", "21:30"), work).nightMinutes).toBe(0);
    // Excusing late doesn't take the night hours away.
    expect(dayResult(present("d", "09:00", "22:30", true), work).nightMinutes).toBe(30);
    expect(dayResult(present("d", "08:00", null), work).nightMinutes).toBe(0);
  });

  it("reads a next-day time out as 24 hours later (ATT-6, PAY-13)", () => {
    const row = { work_date: "d", status: "present" as const, morning_in: "07:30:00", morning_out: "12:00:00", afternoon_in: "13:00:00", afternoon_out: "06:30:00", ends_next_day: true };
    const saved = savedDay(row);
    expect(dayResult(saved.entry, work)).toMatchObject({ nightMinutes: 480, undertimeMinutes: 0 });
    expect(overtimeMinutes("present", saved.overtimeIn, saved.overtimeOut, { start: "07:30", end: "17:00" }, saved.sessions.nextDay)).toBe(810);
  });

  it("flags a present day with a missing time out", () => {
    expect(dayResult(present("d", "08:00", null), work).missingTime).toBe(true);
  });
});

describe("summarizeCutoff", () => {
  it("adds up a cutoff", () => {
    // 16-31 Oct 2026: 14 working days (Sundays 18 and 25 are rest days).
    const entries: AttendanceEntry[] = [
      present("2026-10-16", "08:20", "17:00"), // 20m late
      present("2026-10-17", "08:00", "16:30"), // 30m undertime
      { ...present("2026-10-19", null, null), status: "half_day" },
      { ...present("2026-10-20", null, null), status: "leave" },
      { ...present("2026-10-21", null, null), status: "absent" },
      present("2026-10-25", "08:00", "17:00"), // a Sunday
    ];
    const s = summarizeCutoff({ start: "2026-10-16", end: "2026-10-31" }, entries, work, [0], []);
    expect(s).toEqual({
      daysWorked: 3,
      halfDays: 1,
      leaveDays: 1,
      absentDays: 1,
      lateMinutes: 20,
      undertimeMinutes: 30,
      missingTimes: 0,
      onDaysOff: 1,
      undertimeToDecide: 1,
    });
  });

  it("stops counting a rest day or holiday entry or a missing time once it's marked checked", () => {
    const entries: AttendanceEntry[] = [
      { ...present("2026-10-25", null, null), checked: true }, // a Sunday, no times
      { ...present("2026-10-26", "08:00", null), checked: true },
      present("2026-10-27", "08:00", null),
    ];
    const s = summarizeCutoff({ start: "2026-10-25", end: "2026-10-27" }, entries, work, [0], []);
    expect([s.onDaysOff, s.missingTimes, s.daysWorked]).toEqual([0, 1, 3]);
  });
});

describe("formatMinutes", () => {
  it("reads as hours and minutes", () => {
    expect(formatMinutes(0)).toBe("0m");
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(120)).toBe("2h");
    expect(formatMinutes(95)).toBe("1h 35m");
  });
});

describe("dayChoices", () => {
  const saints = { date: "2026-11-01", name: "All Saints' Day", kind: "special_non_working" as const };
  const bonifacio = { date: "2026-11-30", name: "Bonifacio Day", kind: "regular" as const };
  const base = { kind: "work" as const, rest: false, holiday: null, saved: null, auto: false };

  it("a plain Sunday starts as Rest day, with no Absent or leave", () => {
    expect(dayChoices({ ...base, kind: "rest", rest: true })).toEqual({ choices: ["present", "half_day"], empty: "Rest day", label: "Rest day" });
  });

  it("a special non-working day on a Sunday is a rest day with both facts in its label", () => {
    expect(dayChoices({ ...base, kind: "holiday", rest: true, holiday: saints })).toEqual({
      choices: ["present", "half_day"],
      empty: "Rest day",
      label: "Rest day · All Saints' Day (special)",
    });
  });

  it("a regular holiday on a Sunday offers Holiday, and fills itself in once passed", () => {
    const sunday = { ...base, kind: "holiday" as const, rest: true, holiday: bonifacio };
    expect(dayChoices(sunday)).toEqual({ choices: ["present", "half_day", "holiday"], empty: "Rest day", label: "Rest day · Bonifacio Day (regular)" });
    expect(dayChoices({ ...sunday, auto: true }).empty).toBeNull();
  });

  it("a weekday starts on No entry yet and offers every choice but Holiday", () => {
    expect(dayChoices(base)).toEqual({ choices: ["present", "half_day", "absent", "leave", "sick_leave", "paternity_leave", "solo_parent_leave", "special_leave_women", "vawc_leave", "maternity_leave_allocation"], empty: "No entry yet", label: null });
  });

  it("a regular holiday on a weekday offers Holiday but not Absent or leave", () => {
    expect(dayChoices({ ...base, kind: "holiday", holiday: bonifacio }).choices).toEqual(["present", "half_day", "holiday"]);
  });

  it("a special non-working weekday starts on Not worked, without Absent or leave", () => {
    expect(dayChoices({ ...base, kind: "holiday", holiday: saints })).toEqual({ choices: ["present", "half_day"], empty: "Not worked", label: "All Saints' Day" });
  });

  it("a regular holiday not yet passed starts on No entry yet", () => {
    expect(dayChoices({ ...base, kind: "holiday", holiday: bonifacio }).empty).toBe("No entry yet");
  });

  it("a saved status stays a choice, and the empty choice stays to clear it", () => {
    expect(dayChoices({ ...base, kind: "rest", rest: true, saved: "absent" })).toEqual({ choices: ["present", "half_day", "absent"], empty: "Rest day", label: "Rest day" });
    expect(dayChoices({ ...base, saved: "present" }).empty).toBe("No entry yet");
    expect(dayChoices({ ...base, kind: "holiday", holiday: saints, saved: "absent" }).choices).toEqual(["present", "half_day", "absent"]);
  });
});

describe("attendanceFlags", () => {
  const none = { daysWorked: 0, halfDays: 0, leaveDays: 0, absentDays: 0, lateMinutes: 0, undertimeMinutes: 0, missingTimes: 0, onDaysOff: 0, undertimeToDecide: 0 };

  it("lists each reason", () => {
    const s = { ...none, missingTimes: 8, onDaysOff: 3 };
    // Empty days are absences waiting for a decision, counted with the requests instead.
    expect(attendanceFlags(s)).toEqual(["8 missing times", "3 on rest days or holidays"]);
    expect(attendanceFlags(none)).toEqual([]);
    expect(attendanceFlags({ ...none, undertimeToDecide: 1 })).toEqual(["1 undertime to decide"]);
  });

  it("counts undertime until it's approved or not approved (PAY-13)", () => {
    const day = { date: "2026-10-16", status: "present" as const, timeIn: "08:00", timeOut: "16:00", excused: false };
    const sum = (undertimeDecided: boolean) => summarizeCutoff({ start: "2026-10-16", end: "2026-10-16" }, [{ ...day, undertimeDecided }], work, [0], []).undertimeToDecide;
    expect(sum(false)).toBe(1);
    expect(sum(true)).toBe(0);
  });

  // Payroll's Needs attention once built its own entries without the day decision,
  // so approved work on a Sunday still counted there (2026-11-12).
  it("stops counting rest day or holiday work once it's decided, from a saved row", () => {
    const row = { work_date: "2026-11-01", status: "present" as const, morning_in: "08:00:00", morning_out: "12:00:00", afternoon_in: "13:00:00", afternoon_out: "17:00:00", excused: false, late_decision: null, undertime_decision: null, checked_at: null };
    const onDaysOff = (day_decision: string | null) =>
      summarizeCutoff({ start: "2026-11-01", end: "2026-11-01" }, [savedDay({ ...row, day_decision }).entry], work, [0], []).onDaysOff;
    expect(onDaysOff(null)).toBe(1);
    expect(onDaysOff("approved")).toBe(0);
  });
});

describe("savedDay", () => {
  const row = { work_date: "2026-11-02", status: "present" as const, morning_in: "08:20:00", morning_out: "12:00:00", afternoon_in: "13:00:00", afternoon_out: "18:30:00", excused: false };

  it("reads the decided entry and the entry before decisions from one row", () => {
    const d = savedDay({ ...row, late_decision: "waived" });
    expect(dayResult(d.entry, work).lateMinutes).toBe(0);
    // The sheet's late request still shows the minutes before the waiver.
    expect(dayResult(d.before, work).lateMinutes).toBe(20);
  });

  it("gives the sessions as saved, and the times overtime counts from", () => {
    const d = savedDay(row);
    expect(d.sessions).toEqual({ morningIn: "08:20", morningOut: "12:00", afternoonIn: "13:00", afternoonOut: "18:30", nextDay: false });
    expect(d.overtimeIn).toBe("08:20");
    expect(d.overtimeOut).toBe("18:30");
  });

  it("has no time out for overtime when a Present day is missing a time", () => {
    expect(savedDay({ ...row, morning_out: null }).overtimeOut).toBeNull();
    expect(savedDay({ ...row, afternoon_in: null }).overtimeOut).toBeNull();
    expect(savedDay({ ...row, afternoon_in: null }).overtimeIn).toBeNull();
  });

  it("takes a half day's time out from its session", () => {
    const d = savedDay({ ...row, status: "half_day", afternoon_in: null, afternoon_out: null });
    expect(d.entry).toMatchObject({ timeIn: "08:20", timeOut: "12:00" });
  });

  it("reads a day with only a date and status, as the look-back days are", () => {
    expect(savedDay({ work_date: "2026-11-02", status: "absent" }).entry).toMatchObject({ status: "absent", timeIn: null, timeOut: null, excused: false });
  });
});

describe("dayLook", () => {
  const work = { work: true, active: true, autoHoliday: false, past: true };
  const day = { status: "present", timeIn: "08:00", timeOut: "17:00" };

  it("needs nothing on a complete working day", () => {
    expect(dayLook(work, day)).toBeNull();
  });

  it("leaves an empty working day to the requests: it's an absence waiting for a decision (ATT-6)", () => {
    expect(dayLook(work, { ...day, status: "" })).toBeNull();
    expect(dayLook({ ...work, work: false }, { ...day, status: "" })).toBeNull();
  });

  it("leaves an empty day alone until it has passed", () => {
    expect(dayLook({ ...work, past: false }, { ...day, status: "" })).toBeNull();
  });

  it("names the missing times on a present day", () => {
    expect(dayLook(work, { ...day, timeOut: "" })).toEqual({ reasons: ["Missing time out"], status: false, timeIn: false, timeOut: true });
    expect(dayLook(work, { ...day, timeIn: "", timeOut: "" })?.reasons).toEqual(["Missing time in and out"]);
    expect(dayLook(work, { ...day, status: "half_day", timeIn: "" })).toBeNull();
  });

  it("flags an entry on a rest day or holiday, with its missing times", () => {
    expect(dayLook({ ...work, work: false }, { status: "present", timeIn: "", timeOut: "" })?.reasons).toEqual(["Entered on a rest day or holiday", "Missing time in and out"]);
  });

  it("leaves a day marked checked alone", () => {
    expect(dayLook({ ...work, work: false, checked: true }, { status: "present", timeIn: "", timeOut: "" })).toBeNull();
  });

  it("leaves decided rest day or holiday work alone, but still names a missing time", () => {
    expect(dayLook({ ...work, work: false, dayOffDecided: true }, day)).toBeNull();
    expect(dayLook({ ...work, work: false, dayOffDecided: true }, { ...day, timeOut: "" })?.reasons).toEqual(["Missing time out"]);
  });

  it("leaves an unsaved automatic holiday alone", () => {
    expect(dayLook({ work: false, active: true, autoHoliday: true, past: true }, { status: "holiday", timeIn: "", timeOut: "" })).toBeNull();
  });
});

describe("pickedTimes (ATT-6: the day is picked by hand)", () => {
  const t = (morningIn: string, morningOut: string, afternoonIn: string, afternoonOut: string) => ({ morningIn, morningOut, afternoonIn, afternoonOut });

  it("reads a Present day in at the morning and out at the afternoon", () => {
    expect(pickedTimes("present", t("07:30", "12:00", "13:00", "17:00"))).toEqual({ timeIn: "07:30", timeOut: "17:00" });
  });

  it("leaves a Present day with a session empty missing its times", () => {
    expect(pickedTimes("present", t("07:30", "12:00", "", ""))).toEqual({ timeIn: "", timeOut: "" });
    expect(pickedTimes("present", t("07:30", "12:00", "13:00", ""))).toEqual({ timeIn: "07:30", timeOut: "" });
  });

  it("reads a half day from the session with times", () => {
    expect(pickedTimes("half_day", t("07:45", "12:00", "", ""))).toEqual({ timeIn: "07:45", timeOut: "12:00" });
    expect(pickedTimes("half_day", t("", "", "13:00", "16:30"))).toEqual({ timeIn: "13:00", timeOut: "16:30" });
  });

  it("gives nothing for a day without work", () => {
    expect(pickedTimes("absent", t("", "", "", ""))).toEqual({ timeIn: "", timeOut: "" });
  });
});

// The same days as the database test attendance_short_minutes in attendance_sessions.test.sql.
describe("late and undertime by session (ATT-7)", () => {
  const draft = { start: "07:30", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [{ start: "10:00", end: "10:15" }, { start: "15:00", end: "15:15" }], graceMinutes: 15 };
  const day = (status: "present" | "half_day", morningIn: string, morningOut: string, afternoonIn: string, afternoonOut: string) =>
    dayResult({ date: "2026-11-16", status, timeIn: null, timeOut: null, excused: false, sessions: { morningIn, morningOut, afternoonIn, afternoonOut } }, draft);

  it("counts lateness back from lunch like the morning's, each with its own grace", () => {
    expect(day("present", "07:30", "12:00", "13:20", "17:00").lateMinutes).toBe(20);
    expect(day("present", "07:45", "12:00", "13:15", "17:00").lateMinutes).toBe(0);
    expect(day("present", "07:50", "12:00", "13:20", "17:00").lateMinutes).toBe(40);
  });

  it("leaves a short break out of late and undertime", () => {
    // Leaving at 14:00 misses 3 hours, less the 15:00 break: 2h 45m.
    expect(day("present", "07:30", "12:00", "13:00", "14:00").undertimeMinutes).toBe(165);
    // In at 10:30 is 3 hours after 07:30, less the 10:00 break.
    expect(day("present", "10:30", "12:00", "13:00", "17:00").lateMinutes).toBe(165);
  });

  it("charges nothing for a missed session, but measures the one worked", () => {
    // Pedro: the morning only. No undertime for the afternoon.
    expect(day("half_day", "07:30", "12:00", "", "")).toMatchObject({ paidDays: 0.5, lateMinutes: 0, undertimeMinutes: 0 });
    // Ana: the afternoon only, in at 13:20.
    expect(day("half_day", "", "", "13:20", "17:00")).toMatchObject({ paidDays: 0.5, lateMinutes: 20, undertimeMinutes: 0 });
    // Leaving the morning at 11:30 on a half day is still 30 minutes short.
    expect(day("half_day", "07:30", "11:30", "", "").undertimeMinutes).toBe(30);
  });
});

describe("sessionsOf, for a day saved with one time in and out", () => {
  const w = { start: "07:30", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [], graceMinutes: 15 };
  const of = (timeIn: string, timeOut: string) => sessionsOf({ status: "present", timeIn, timeOut }, w);

  it("splits a full day at the lunch break", () => {
    expect(of("07:30", "17:00")).toEqual({ morningIn: "07:30", morningOut: "12:00", afternoonIn: "13:00", afternoonOut: "17:00" });
  });

  it("puts a time inside the lunch hour in the session it can belong to", () => {
    expect(of("08:00", "12:30")).toEqual({ morningIn: "08:00", morningOut: "12:30", afternoonIn: "", afternoonOut: "" });
    expect(of("12:30", "17:00")).toEqual({ morningIn: "", morningOut: "", afternoonIn: "12:30", afternoonOut: "17:00" });
  });
});

describe("field day (ATT-6, PAY-13)", () => {
  // The real schedule: 07:30–12:00, 13:00–17:00, two unpaid 15-minute breaks, 480 paid minutes.
  const draft = { start: "07:30", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [{ start: "10:00", end: "10:15" }, { start: "15:00", end: "15:15" }], graceMinutes: 15 };
  const row = (status: "present" | "half_day", timeIn: string, timeOut: string, over: Record<string, unknown> = {}) =>
    ({ work_date: "2026-11-17", status, morning_in: timeIn, morning_out: null, afternoon_in: null, afternoon_out: timeOut, field_day: true, ...over }) as const;
  const field = (...args: Parameters<typeof row>) => dayResult(savedDay(row(...args)).entry, draft);

  it.each([
    ["07:00", "15:00", 0],
    ["08:00", "14:00", 120],
    ["14:00", "22:00", 0],
  ])("counts %s–%s as %i minutes of undertime and no late", (timeIn, timeOut, undertimeMinutes) => {
    expect(field("present", timeIn, timeOut)).toMatchObject({ paidDays: 1, lateMinutes: 0, undertimeMinutes, missingTime: false });
  });

  it("expects 4 hours on a half day", () => {
    expect(field("half_day", "08:00", "11:00")).toMatchObject({ paidDays: 0.5, lateMinutes: 0, undertimeMinutes: 60 });
  });

  it("reads a next-day time out as 24 hours later", () => {
    expect(field("present", "18:00", "02:00", { ends_next_day: true })).toMatchObject({ undertimeMinutes: 0, nightMinutes: 240 });
    expect(field("present", "20:00", "03:00", { ends_next_day: true }).undertimeMinutes).toBe(60);
  });

  it("drops undertime on an excused day or a waived one", () => {
    expect(field("present", "08:00", "14:00", { excused: true }).undertimeMinutes).toBe(0);
    expect(field("present", "08:00", "14:00", { undertime_decision: "waived" }).undertimeMinutes).toBe(0);
  });

  it("flags a missing time and counts no undertime for it", () => {
    expect(field("present", "08:00", null as unknown as string)).toMatchObject({ missingTime: true, undertimeMinutes: 0 });
  });

  it("takes its time in and time out from the morning time in and the afternoon time out", () => {
    expect(savedDay(row("present", "14:00", "22:00")).entry).toMatchObject({ timeIn: "14:00", timeOut: "22:00" });
    expect(pickedTimes("half_day", { morningIn: "08:00", morningOut: "", afternoonIn: "", afternoonOut: "11:00", fieldDay: true })).toEqual({ timeIn: "08:00", timeOut: "11:00" });
  });

  it("leaves office days as they were", () => {
    expect(dayResult(savedDay(row("present", "08:00", "14:00", { field_day: false, morning_out: "12:00", afternoon_in: "13:00" })).entry, draft))
      .toMatchObject({ lateMinutes: 30, undertimeMinutes: 165 });
  });
});
