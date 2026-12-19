import { describe, expect, it } from "vitest";
import { dayRequestKind, isDayRequestWaiting, overtimeMinutes, overtimeParts } from "./attendance-requests";

describe("day requests", () => {
  it("counts undecided half days, absences and leave as waiting", () => {
    for (const status of ["half_day", "absent", "leave", "sick_leave"] as const) {
      expect(isDayRequestWaiting(status, null)).toBe(true);
      expect(isDayRequestWaiting(status, "approved")).toBe(false);
    }
    expect(isDayRequestWaiting("present", null)).toBe(false);
    expect(isDayRequestWaiting("holiday", null)).toBe(false);
  });

  it("keeps a rejected request in its original tab without counting its replacement as waiting", () => {
    expect(dayRequestKind("leave")).toBe("leave");
    expect(isDayRequestWaiting("absent", "rejected")).toBe(false);
  });

  it("treats a half day on a rest day or holiday as one rest day or holiday work request", () => {
    expect(dayRequestKind("half_day", true)).toBe("day_off_work");
    expect(isDayRequestWaiting("present", null, true)).toBe(true);
    expect(isDayRequestWaiting("rest_day", null, true)).toBe(false);
  });

  it("requires a new decision when a calendar change turns an approved half day into rest day or holiday work", () => {
    expect(isDayRequestWaiting("half_day", "approved", true, false)).toBe(true);
    expect(isDayRequestWaiting("half_day", "approved", true, true)).toBe(false);
  });
});

describe("overtime outside the schedule (PAY-11)", () => {
  const work = { start: "07:30", end: "17:00" };
  it.each([
    ["present", "07:30", "17:14", 0],
    ["present", "07:30", "17:29", 0],
    ["present", "07:30", "17:30", 30],
    ["present", "07:30", "17:55", 55],
    ["present", "07:30", "18:29", 89],
    ["present", "07:00", "17:00", 0],
    ["present", "07:10", "17:00", 0],
    ["present", "06:59", "17:00", 31],
    ["present", "06:00", "19:00", 210],
    ["half_day", "06:00", "19:00", 0],
    ["absent", "06:00", "19:00", 0],
    ["leave", "06:00", "19:00", 0],
  ] as const)("counts %s from %s to %s as %i minutes", (status, timeIn, timeOut, expected) => {
    expect(overtimeMinutes(status, timeIn, timeOut, work)).toBe(expected);
  });

  it("has none without the times", () => {
    expect(overtimeMinutes("present", null, null, work)).toBe(0);
  });

  it("counts a next-day time out as 24 hours later", () => {
    expect(overtimeMinutes("present", "07:30", "06:30", work, true)).toBe(810);
  });

  it("moves the cut-offs with the schedule", () => {
    expect(overtimeMinutes("present", "07:29", "18:00", { start: "08:00", end: "17:30" })).toBe(31 + 30);
  });

  // A field day (ATT-6): every minute past time in + 480, with no cut-offs (PAY-11, D10).
  it.each([
    ["present", "06:00", "17:00", false, 180],
    ["present", "07:00", "15:00", false, 0],
    ["present", "07:00", "15:01", false, 1],
    ["present", "14:00", "22:00", false, 0],
    ["present", "20:00", "07:00", true, 180],
    ["half_day", "06:00", "17:00", false, 0],
  ] as const)("counts a field day %s from %s to %s (next day %s) as %i minutes", (status, timeIn, timeOut, nextDay, expected) => {
    expect(overtimeMinutes(status, timeIn, timeOut, work, nextDay, true)).toBe(expected);
  });

  it("puts a night field day's overtime on the next date", () => {
    expect(overtimeParts("2026-11-17", 180, "present", "20:00", "07:00", work, true, true))
      .toEqual([{ date: "2026-11-18", minutes: 180, night: 120 }]);
    expect(overtimeParts("2026-11-17", 60, "present", "06:00", "17:00", work, false, true))
      .toEqual([{ date: "2026-11-17", minutes: 60, night: 0 }]);
  });
});
