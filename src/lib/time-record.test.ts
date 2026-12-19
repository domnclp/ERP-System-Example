import { describe, expect, it } from "vitest";
import { cutoffDays } from "./cutoffs";
import { hoursMinutes, hoursWorked, scheduleLabel, sheetDepartments, sheetPages, sheetRow, sheetTotals, timeRecordRows, type SheetRow } from "./time-record";

const work = {
  start: "07:30", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00",
  breaks: [{ start: "10:00", end: "10:15" }, { start: "15:00", end: "15:15" }], graceMinutes: 15,
};
// Mon Dec 7 to Sun Dec 13 2026; Tue Dec 8 is a regular holiday for the test, Sat Dec 12 a special one.
const days = cutoffDays("2026-12-07", "2026-12-13", [0], [
  { date: "2026-12-08", name: "Test holiday", kind: "regular" },
  { date: "2026-12-12", name: "Test special", kind: "special_non_working" },
]).days;
const row = (work_date: string, status: string, times: Partial<Record<"morning_in" | "morning_out" | "afternoon_in" | "afternoon_out", string>> = {}, extra = {}) => ({
  work_date, status, morning_in: null, morning_out: null, afternoon_in: null, afternoon_out: null, ends_next_day: false, field_day: false, ...times, ...extra,
}) as Parameters<typeof timeRecordRows>[1][number];

describe("scheduleLabel (ATT-12)", () => {
  it("prints the two sessions, or Flexible schedule", () => {
    expect(scheduleLabel(work, false)).toBe("7:30 AM–12:00 PM, 1:00–5:00 PM");
    expect(scheduleLabel(work, true)).toBe("Flexible schedule");
  });
});

describe("timeRecordRows (ATT-12)", () => {
  it("prints each date with the sheet's status, times, and late, undertime and overtime as measured", () => {
    const rows = timeRecordRows(days, [
      // 20 minutes late, excused: the record still shows the measured minutes.
      row("2026-12-07", "present", { morning_in: "07:50", morning_out: "12:00", afternoon_in: "13:00", afternoon_out: "18:00" }, { excused: true }),
      row("2026-12-09", "vawc_leave"),
      row("2026-12-10", "half_day", { afternoon_in: "13:00", afternoon_out: "16:00" }),
    ], work, false);
    expect(rows.map((r) => r.status)).toEqual(["Present", "Holiday", "Confidential leave", "Half day", "No entry yet", "Not worked", "Rest day"]);
    expect(rows[0]).toEqual({ date: "Mon, Dec 7", status: "Present", times: ["7:50 AM", "12:00 PM", "1:00 PM", "6:00 PM"], late: "20m", undertime: "", overtime: "1h" });
    expect(rows[3]).toMatchObject({ times: ["", "", "1:00 PM", "4:00 PM"], undertime: "1h" });
    expect(rows[4].times).toEqual(["", "", "", ""]);
  });

  it("gives a flexible schedule one time in and one time out, a next-day time out marked", () => {
    const rows = timeRecordRows(days, [
      row("2026-12-07", "present", { morning_in: "20:00", afternoon_out: "05:00" }, { field_day: true, ends_next_day: true }),
      row("2026-12-09", "half_day", { morning_in: "08:00", morning_out: "12:00" }),
      // A missing morning time in stays missing.
      row("2026-12-10", "present", { afternoon_in: "13:00", afternoon_out: "17:00" }),
    ], work, true);
    expect(rows[3].times).toEqual(["", "5:00 PM"]);
    expect(rows[0]).toMatchObject({ times: ["8:00 PM", "5:00 AM (next day)"], late: "", undertime: "", overtime: "1h" });
    expect(rows[2].times).toEqual(["8:00 AM", "12:00 PM"]);
    expect(rows[1].times).toEqual(["", ""]);
  });
});

describe("sheetRow (ATT-12)", () => {
  it("shows the regular hours as measured, and one letter for anything else", () => {
    const r = sheetRow("Abella, Lorna", days, [
      // 20 minutes late, excused, and an hour of overtime: the hours leave out both.
      row("2026-12-07", "present", { morning_in: "07:50", morning_out: "12:00", afternoon_in: "13:00", afternoon_out: "18:00" }, { excused: true }),
      row("2026-12-09", "vawc_leave"),
      row("2026-12-10", "half_day", { afternoon_in: "13:00", afternoon_out: "16:00" }),
      row("2026-12-11", "absent"),
    ], work);
    // Mon worked, Tue regular holiday, Wed leave, Thu half day, Fri absent, Sat special day not worked, Sun rest day.
    expect(r.days).toEqual([{ minutes: 460 }, { mark: "H" }, { mark: "L" }, { minutes: 180 }, { mark: "A" }, { mark: "" }, { mark: "" }]);
    expect(r).toMatchObject({ name: "Abella, Lorna", hours: 640, late: 20, undertime: 60, overtime: 60 });
  });

  it("marks a day with no entry, shows work on a day off, and reads saved holidays and rest days", () => {
    const whole = { morning_in: "07:30", morning_out: "12:00", afternoon_in: "13:00", afternoon_out: "17:00" };
    const r = sheetRow("", days, [row("2026-12-08", "holiday"), row("2026-12-12", "present", whole), row("2026-12-13", "rest_day")], work);
    expect(r.days).toEqual([{ mark: "–" }, { mark: "H" }, { mark: "–" }, { mark: "–" }, { mark: "–" }, { minutes: 480 }, { mark: "" }]);
  });

  it("pays a field day's first 8 hours, across midnight, and what was worked on a short one", () => {
    const r = sheetRow("", days, [
      row("2026-12-07", "present", { morning_in: "20:00", afternoon_out: "05:00" }, { field_day: true, ends_next_day: true }),
      row("2026-12-09", "present", { morning_in: "08:00", afternoon_out: "14:30" }, { field_day: true }),
    ], work);
    expect(r.days[0]).toEqual({ minutes: 480 });
    expect(r.days[2]).toEqual({ minutes: 390 });
    expect(r).toMatchObject({ hours: 870, undertime: 90, overtime: 60 });
  });

  it("shows a Present day missing a time as its paid hours", () => {
    expect(sheetRow("", days, [row("2026-12-07", "present", { morning_in: "07:30", morning_out: "12:00" })], work).days[0]).toEqual({ minutes: 480 });
  });
});

const person = (name: string, minutes = 480): SheetRow => ({ name, days: [{ minutes }, { mark: "A" }], hours: minutes, late: 5, undertime: 0, overtime: 30 });

describe("sheetTotals and the hours' format (ATT-12)", () => {
  it("adds each date and each total", () => {
    expect(sheetTotals([person("a"), person("b", 426)])).toEqual({ days: [906, 0], hours: 906, late: 10, undertime: 0, overtime: 60 });
  });
  it("prints whole hours alone and the rest as hours:minutes", () => {
    expect([480, 426, 0, 234289].map(hoursWorked)).toEqual(["8", "7:06", "0", "3904:49"]);
    expect([44, 60].map(hoursMinutes)).toEqual(["0:44", "1:00"]);
  });
});

describe("sheetDepartments (ATT-12)", () => {
  it("puts departments in name order, keeps the people's order, and ends with No department", () => {
    const people = [["Sales", "a"], [null, "b"], ["Accounting", "c"], ["Sales", "d"]] as const;
    expect(sheetDepartments(people.map(([department, name]) => ({ department, row: person(name) }))).map((d) => [d.name, d.rows.map((r) => r.name)]))
      .toEqual([["Accounting", ["c"]], ["Sales", ["a", "d"]], ["No department", ["b"]]]);
  });
});

describe("sheetPages (ATT-12)", () => {
  // A heading is 2 high, a row 1 and a total row 1.
  const height = { head: 2, row: 1, total: 1 };
  const department = (name: string, n: number) => ({ name, rows: Array.from({ length: n }, (_, i) => person(`${name}${i + 1}`)) });
  const layout = (sizes: number[], first: number, other: number) =>
    sheetPages(sizes.map((n, i) => department("ABC"[i], n)), { first, other }, height).map((page) => page.map((p) => `${p.department.name}${p.start + 1}-${p.start + p.rows.length}${p.last ? " total" : ""}`));

  it("shares a page between departments", () => {
    expect(layout([3, 2], 11, 11)).toEqual([["A1-3 total", "B1-2 total"]]);
  });
  it("runs a department over several pages, its total row only at its end", () => {
    expect(layout([20], 10, 12)).toEqual([["A1-8"], ["A9-18"], ["A19-20 total"]]);
  });
  it("moves a department whose heading would have fewer than two employees", () => {
    // After A (6 high), 3 is left: room for B's heading and one employee.
    expect(layout([3, 5], 9, 12)).toEqual([["A1-3 total"], ["B1-5 total"]]);
    expect(layout([3, 5], 10, 12)).toEqual([["A1-3 total", "B1-2"], ["B3-5 total"]]);
  });
  it("keeps a department of one or two whole", () => {
    expect(layout([3, 1], 9, 12)).toEqual([["A1-3 total"], ["B1-1 total"]]);
    expect(layout([3, 2], 10, 12)).toEqual([["A1-3 total"], ["B1-2 total"]]);
  });
  it("never leaves the total row alone on a page", () => {
    // All 8 rows fit on page 1, their total doesn't.
    expect(layout([8], 10, 12)).toEqual([["A1-7"], ["A8-8 total"]]);
  });
});
