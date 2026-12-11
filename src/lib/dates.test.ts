import { describe, expect, it } from "vitest";
import {
  formatClock,
  formatDate,
  parseClock,
  formatDateWithWeekday,
  formatDayMonth,
  formatDayRange,
  formatFieldDate,
  formatFullDayMonth,
  formatLongDate,
  formatLongPeriod,
  formatMonthYear,
  formatPeriod,
  formatStamp,
  formatStampDate,
  todayInManila,
  pickMonth,
  shiftMonth,
} from "./dates";

// Every date reads month first (Super Admin, 2026-10-27).

describe("single dates", () => {
  it("writes the month first", () => {
    expect(formatDate("2026-01-01")).toBe("Jan 1, 2026");
    expect(formatDateWithWeekday("2026-11-05")).toBe("Thu, Nov 5, 2026");
    expect(formatDayMonth("2026-11-15")).toBe("Nov 15");
    expect(formatFullDayMonth("2026-10-27")).toBe("October 27");
    expect(formatLongDate("2026-10-15")).toBe("October 15, 2026");
    expect(formatMonthYear("2026-10-15")).toBe("October 2026");
  });

  it("shortens September to Sept, as admins write it", () => {
    expect(formatDate("2026-09-24")).toBe("Sept 24, 2026");
    expect(formatFieldDate("2026-09-24")).toBe("Sept 24, 2026");
    expect(formatDayRange("2026-09-29", "2026-10-02")).toBe("Sept 29 – Oct 2");
  });

  it("never shifts a calendar date", () => {
    expect(formatDate("2026-01-01")).toBe("Jan 1, 2026");
    expect(formatFieldDate("2026-05-01")).toBe("May 1, 2026");
  });
});

describe("cutoff periods", () => {
  it("names the month once when both dates share it", () => {
    expect(formatPeriod("2026-10-16", "2026-10-31")).toBe("Oct 16–31, 2026");
    expect(formatPeriod("2026-10-28", "2026-11-03")).toBe("Oct 28 – Nov 3, 2026");
    expect(formatPeriod("2026-12-16", "2027-01-15")).toBe("Dec 16, 2026 – Jan 15, 2027");
  });

  it("writes months in full on the cutoff pages", () => {
    expect(formatLongPeriod("2026-10-16", "2026-10-31")).toBe("October 16–31, 2026");
    expect(formatLongPeriod("2026-10-28", "2026-11-03")).toBe("October 28 – November 3, 2026");
    expect(formatLongPeriod("2026-12-16", "2027-01-15")).toBe("December 16, 2026 – January 15, 2027");
  });

  it("drops the year when asked", () => {
    expect(formatLongPeriod("2026-10-16", "2026-10-31", { year: false })).toBe("October 16–31");
    expect(formatLongPeriod("2026-10-28", "2026-11-03", { year: false })).toBe("October 28 – November 3");
    expect(formatDateWithWeekday("2026-11-05", { year: false })).toBe("Thu, Nov 5");
  });

  it("writes a run of days without the year", () => {
    expect(formatDayRange("2026-10-16", "2026-10-16")).toBe("Oct 16");
    expect(formatDayRange("2026-10-16", "2026-10-17")).toBe("Oct 16–17");
    expect(formatDayRange("2026-10-30", "2026-11-02")).toBe("Oct 30 – Nov 2");
  });
});

describe("timestamps", () => {
  it("shows Manila time, month first", () => {
    expect(formatStampDate("2026-10-24T07:39:00Z")).toBe("Oct 24, 2026");
    expect(formatStamp("2026-10-24T07:39:00Z")).toBe("Oct 24, 2026, 3:39 PM");
  });

  // Every trail line ("Approved by …, Nov 12, 2026, 1:34 PM") goes through formatStamp,
  // so it must read the same whatever the laptop's or server's clock is set to.
  it.each(["UTC", "America/Los_Angeles", "Europe/London", "Asia/Tokyo", "Pacific/Kiritimati", "Asia/Manila"])(
    "shows Manila time when the machine is on %s",
    (zone) => {
      const before = process.env.TZ;
      process.env.TZ = zone;
      try {
        // 17:30 UTC on Oct 24 is already 1:30 AM on Oct 25 in Manila.
        expect(formatStamp("2026-10-24T17:30:00Z")).toBe("Oct 25, 2026, 1:30 AM");
        expect(formatStamp(new Date("2026-10-24T17:30:00Z"))).toBe("Oct 25, 2026, 1:30 AM");
        expect(formatStampDate("2026-10-24T17:30:00Z")).toBe("Oct 25, 2026");
        expect(todayInManila(new Date("2026-10-24T17:30:00Z"))).toBe("2026-10-25");
      } finally {
        process.env.TZ = before;
      }
    },
  );
});

describe("todayInManila", () => {
  it("uses Manila's date, not the server's", () => {
    // 20:00 UTC on Dec 31 is already Jan 1 in Manila (UTC+8).
    expect(todayInManila(new Date("2025-12-31T20:00:00Z"))).toBe("2026-01-01");
    expect(todayInManila(new Date("2026-01-01T15:59:00Z"))).toBe("2026-01-01");
  });
});

describe("clock times", () => {
  it("reads what people type", () => {
    expect(parseClock("8:16 am")).toBe("08:16");
    expect(parseClock("8:16AM")).toBe("08:16");
    expect(parseClock("5pm")).toBe("17:00");
    expect(parseClock(" 5 p.m. ")).toBe("17:00");
    expect(parseClock("17:00")).toBe("17:00");
    expect(parseClock("8:16")).toBe("08:16");
    expect(parseClock("12:00 am")).toBe("00:00");
    expect(parseClock("12:30 pm")).toBe("12:30");
  });
  it("refuses what isn't a time", () => {
    for (const bad of ["", "5", "13 pm", "0 am", "8:60", "24:00", "noon", "8:5"]) expect(parseClock(bad)).toBeNull();
  });
  it("writes the stored time for a field", () => {
    expect(formatClock("00:00")).toBe("12:00 AM");
    expect(formatClock("12:00")).toBe("12:00 PM");
    expect(formatClock("17:00")).toBe("5:00 PM");
    expect(formatClock("08:05:00")).toBe("8:05 AM");
  });
});

describe("pickMonth", () => {
  it("takes a month from the address with its first and last day", () => {
    expect(pickMonth("2024-02", "2026-12-05")).toEqual({ month: "2024-02", from: "2024-02-01", to: "2024-02-29" });
  });
  it("falls back to today's month", () => {
    for (const asked of [undefined, "2026-13", "nope", ["2026-01"]]) {
      expect(pickMonth(asked, "2026-12-05")).toEqual({ month: "2026-12", from: "2026-12-01", to: "2026-12-31" });
    }
  });
});

describe("shiftMonth", () => {
  it("crosses years", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});
