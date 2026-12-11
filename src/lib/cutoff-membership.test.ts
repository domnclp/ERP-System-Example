import { describe, expect, it } from "vitest";
import { expectedInCutoff, expectedOn, isEmptyDay, keptBale, onAttendanceList, passed, type Member } from "./cutoff-membership";

const today = "2026-11-21";
const active: Member = { status: "active", hireDate: null };
const onLeave: Member = { status: "on_leave", hireDate: null };
const separated: Member = { status: "separated", hireDate: null };
// Last day of work November 18 (decision 20).
const leaver: Member = { status: "separated", hireDate: null, separatedOn: "2026-11-18" };
const hiredMid: Member = { status: "active", hireDate: "2026-11-20" };
const work = (date: string) => ({ date, kind: "work" });

describe("passed", () => {
  it("is a date before today; today and later are No entry yet", () => {
    expect(passed("2026-11-20", today)).toBe(true);
    expect(passed(today, today)).toBe(false);
    expect(passed("2026-11-22", today)).toBe(false);
  });
});

describe("expected to attend", () => {
  it.each([
    ["active", active, "2026-11-18", true],
    ["on leave", onLeave, "2026-11-18", true],
    ["separated", separated, "2026-11-18", false],
    ["separated, on the last day of work", leaver, "2026-11-18", true],
    ["separated, after the last day of work", leaver, "2026-11-19", false],
    ["hired mid-cutoff, before the hire date", hiredMid, "2026-11-18", false],
    ["hired mid-cutoff, on the hire date", hiredMid, "2026-11-20", true],
  ])("on a date: %s", (_, p, date, expected) => {
    expect(expectedOn(p, date)).toBe(expected);
  });

  it("in a cutoff counts anyone hired by the period end", () => {
    expect(expectedInCutoff(hiredMid, { end: "2026-11-30" })).toBe(true);
    expect(expectedInCutoff({ status: "active", hireDate: "2026-12-01" }, { end: "2026-11-30" })).toBe(false);
    expect(expectedInCutoff(onLeave, { end: "2026-11-30" })).toBe(true);
    expect(expectedInCutoff(separated, { end: "2026-11-30" })).toBe(false);
  });
});

describe("isEmptyDay (ATT-6)", () => {
  it.each([
    ["a passed working day, nothing entered", active, work("2026-11-18"), false, true],
    ["today", active, work(today), false, false],
    ["a later day", active, work("2026-11-24"), false, false],
    ["something entered", active, work("2026-11-18"), true, false],
    ["a rest day", active, { date: "2026-11-16", kind: "rest" }, false, false],
    ["a holiday", active, { date: "2026-11-16", kind: "holiday" }, false, false],
    ["on leave", onLeave, work("2026-11-18"), false, false],
    ["separated", separated, work("2026-11-18"), false, false],
    ["separated, on the last day of work", leaver, work("2026-11-18"), false, true],
    ["separated, after the last day of work", leaver, work("2026-11-19"), false, false],
    ["before the hire date", hiredMid, work("2026-11-18"), false, false],
    ["on the hire date", hiredMid, work("2026-11-20"), false, true],
  ])("%s", (_, p, day, entered, expected) => {
    expect(isEmptyDay(p, day, entered, today)).toBe(expected);
  });
});

describe("onAttendanceList", () => {
  const day = [{ work_date: "2026-11-18" }];
  it.each([
    ["active with nothing", active, [], [], true],
    ["separated with saved days", separated, day, [], true],
    ["separated with bale that wasn't rejected", separated, [], [{ decision: null }], true],
    ["separated with approved bale", separated, [], [{ decision: "approved" }], true],
    ["separated with only rejected bale", separated, [], [{ decision: "rejected" }], false],
    ["separated with nothing (only an adjustment)", separated, [], [], false],
    ["separated with nothing, last day of work in the cutoff", leaver, [], [], true],
    ["separated with nothing, last day of work before the cutoff", { ...leaver, separatedOn: "2026-11-15" }, [], [], false],
  ])("%s", (_, p, days, bale, expected) => {
    expect(onAttendanceList(p, days, bale, { start: "2026-11-16" })).toBe(expected);
  });
});

describe("keptBale", () => {
  it("leaves out rejected bale", () => {
    expect(keptBale([{ decision: "rejected" }, { decision: null }, { decision: "approved" }, {}])).toEqual([{ decision: null }, { decision: "approved" }, {}]);
  });
});
