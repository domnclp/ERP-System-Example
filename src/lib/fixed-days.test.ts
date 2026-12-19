import { describe, expect, it } from "vitest";
import { fixedDayCount } from "./fixed-days";

// Sundays are rest days. 16–30 Nov 2026 has 13 days that aren't, 1–15 Nov has
// 12, and 16–31 Dec has 14.
const nov = { start: "2026-11-16", end: "2026-11-30" };
const count = (over: Partial<Parameters<typeof fixedDayCount>[0]> = {}) =>
  fixedDayCount({ period: nov, restDays: [0], hireDate: "2020-01-01", separatedOn: null, ...over });

describe("fixedDayCount (PAY-28)", () => {
  it("is 13 on a full cutoff, however many days aren't rest days", () => {
    expect(count()).toBe(13);
    expect(count({ period: { start: "2026-11-01", end: "2026-11-15" } })).toBe(13);
    expect(count({ period: { start: "2026-12-16", end: "2026-12-31" } })).toBe(13);
    expect(count({ hireDate: null })).toBe(13);
  });

  it("counts a hire from the hire date, and a hire after only a rest day as full", () => {
    // Wed Nov 25 to Mon Nov 30, less Sunday Nov 29.
    expect(count({ hireDate: "2026-11-25" })).toBe(5);
    expect(count({ hireDate: "2026-11-25", restDays: [0, 6] })).toBe(4);
    // Sunday Nov 1 is the only day missed.
    expect(count({ period: { start: "2026-11-01", end: "2026-11-15" }, hireDate: "2026-11-02" })).toBe(13);
  });

  it("counts a leaver up to the separation date, at most 13", () => {
    expect(count({ separatedOn: "2026-11-20" })).toBe(5);
    // 13 of 16–31 Dec's 14 days.
    expect(count({ period: { start: "2026-12-16", end: "2026-12-31" }, separatedOn: "2026-12-30" })).toBe(13);
    expect(count({ period: { start: "2026-12-16", end: "2026-12-31" }, separatedOn: "2026-12-29" })).toBe(12);
  });

  it("is 0 outside their employment", () => {
    expect(count({ hireDate: "2026-12-01" })).toBe(0);
    expect(count({ separatedOn: "2026-11-14" })).toBe(0);
  });

  it("takes maternity leave days that aren't rest days off the 13", () => {
    // Nov 23 to 28 and Nov 30: 7 days, so 6 are left, as many as she worked.
    expect(count({ maternity: [{ start: "2026-11-23", end: "2026-12-30" }] })).toBe(6);
    // 16–19 Dec off a 14-day cutoff: 9, so fixed pay and the differential pay 13.
    expect(count({ period: { start: "2026-12-16", end: "2026-12-31" }, maternity: [{ start: "2026-12-16", end: "2026-12-19" }] })).toBe(9);
    // On leave the whole cutoff, never below 0.
    expect(count({ period: { start: "2026-12-16", end: "2026-12-31" }, maternity: [{ start: "2026-12-01", end: "2027-03-01" }] })).toBe(0);
    // Overlapping periods count a day once; a period outside the cutoff counts none.
    expect(count({ maternity: [{ start: "2026-11-16", end: "2026-11-18" }, { start: "2026-11-17", end: "2026-11-18" }, { start: "2026-10-01", end: "2026-11-15" }] })).toBe(10);
  });

  it("takes maternity leave off only the days they were employed", () => {
    expect(count({ hireDate: "2026-11-25", maternity: [{ start: "2026-11-20", end: "2026-11-26" }] })).toBe(3);
  });

  it("counts from a later day, such as a wage differential's start", () => {
    // Nov 10 to 15, less Sunday Nov 15.
    expect(count({ period: { start: "2026-11-01", end: "2026-11-15" }, from: "2026-11-10" })).toBe(5);
  });
});
