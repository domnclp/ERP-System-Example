import { describe, expect, it } from "vitest";
import { FIELD_MIDDLE_TIMES, fieldRowProblem, importNextDay } from "./attendance-import";

const row = (morningIn: string, afternoonOut: string, morningOut = "", afternoonIn = "") => ({ morningIn, morningOut, afternoonIn, afternoonOut });

describe("fieldRowProblem", () => {
  it("accepts a time in and a time out, any time on the date", () => {
    expect(fieldRowProblem(row("14:00", "22:00"))).toBeNull();
    expect(fieldRowProblem(row("20:00", "07:00"))).toBeNull();
  });
  it("refuses the middle times", () => {
    expect(fieldRowProblem(row("08:00", "17:00", "12:00", "13:00"))).toBe(FIELD_MIDDLE_TIMES);
    expect(fieldRowProblem(row("08:00", "17:00", "", "13:00"))).toBe(FIELD_MIDDLE_TIMES);
  });
  it("refuses a time out equal to the time in, or a next-day one after 07:00", () => {
    expect(fieldRowProblem(row("08:00", "08:00"))).toBe("Time out isn't after time in");
    expect(fieldRowProblem(row("20:00", "07:01"))).toBe("A next-day time out must be 07:00 or earlier.");
  });
});

describe("importNextDay", () => {
  it("reads a time out before the time in as the next day", () => {
    expect(importNextDay(row("20:00", "03:00"), true)).toBe(true);
    expect(importNextDay(row("14:00", "22:00"), true)).toBe(false);
  });
  it("compares the afternoon session for office rows", () => {
    expect(importNextDay(row("08:00", "01:00", "12:00", "13:00"), false)).toBe(true);
    expect(importNextDay(row("20:00", "03:00"), false)).toBe(false);
  });
});
