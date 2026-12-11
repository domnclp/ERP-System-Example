import { describe, expect, it } from "vitest";
import { checkCutoff, reviewBlocked, cutoffDays, cutoffGap, dayTiles, emptyWorkDays, enteredByDay, isWorkingDay, payDaysOff, pickCurrentCutoff, runMove, runSteps, sameHalfLastMonth, suggestedHalf, type CutoffHalf, type Holiday, type OtherCutoff } from "./cutoffs";

describe("isWorkingDay", () => {
  const holidays: Holiday[] = [
    { date: "2026-11-30", name: "Bonifacio Day", kind: "regular" },
    { date: "2026-02-25", name: "EDSA", kind: "special_working" },
  ];

  it("is false on a rest day", () => {
    expect(isWorkingDay("2026-11-15", [0], [])).toBe(false); // a Sunday
    expect(isWorkingDay("2026-11-16", [0], [])).toBe(true);
  });

  it("is false on a holiday, except a special working day", () => {
    expect(isWorkingDay("2026-11-30", [0], holidays)).toBe(false);
    expect(isWorkingDay("2026-02-25", [0], holidays)).toBe(true);
  });
});

describe("payDaysOff", () => {
  const cutoffs = [
    { id: "a", payDay: "2026-11-30" }, // a Monday
    { id: "b", payDay: "2026-11-20" }, // a Friday
  ];

  it("finds the cutoff whose pay day is now a holiday", () => {
    const holidays: Holiday[] = [{ date: "2026-11-30", name: "Bonifacio Day", kind: "regular" }];
    expect(payDaysOff(cutoffs, [0], holidays).map((c) => c.id)).toEqual(["a"]);
  });

  it("finds the cutoff whose pay day is now a rest day", () => {
    expect(payDaysOff(cutoffs, [0, 5], []).map((c) => c.id)).toEqual(["b"]);
  });

  it("leaves a pay day on a special working day alone", () => {
    const holidays: Holiday[] = [{ date: "2026-11-30", name: "Special", kind: "special_working" }];
    expect(payDaysOff(cutoffs, [0], holidays)).toEqual([]);
  });
});

describe("cutoffDays", () => {
  const holidays: Holiday[] = [
    { date: "2026-11-01", name: "All Saints' Day", kind: "special_non_working" }, // a Sunday
    { date: "2026-11-02", name: "All Souls' Day", kind: "special_non_working" }, // a Monday
    { date: "2026-02-25", name: "EDSA", kind: "special_working" },
  ];

  it("counts Monday to Saturday as working days", () => {
    // Oct 16–31, 2026 has two Sundays (18, 25).
    expect(cutoffDays("2026-10-16", "2026-10-31", [0], []).workingDays).toBe(14);
  });

  it("takes holidays on working days out, but not holidays on rest days", () => {
    const r = cutoffDays("2026-11-01", "2026-11-15", [0], holidays);
    // 15 days, Sundays 1, 8, 15; All Souls' on a Monday.
    expect(r.workingDays).toBe(11);
    expect(r.holidays.map((h) => h.name)).toEqual(["All Saints' Day", "All Souls' Day"]);
    expect(r.days[0].rest).toBe(true);
  });

  it("treats a special working day as an ordinary working day", () => {
    const r = cutoffDays("2026-02-16", "2026-02-28", [0], holidays);
    expect(r.holidays).toEqual([]);
    expect(r.days.find((d) => d.date === "2026-02-25")?.kind).toBe("work");
  });
});

describe("dayTiles", () => {
  const holidays: Holiday[] = [{ date: "2026-10-31", name: "Halloween test", kind: "special_non_working" }];
  const days = cutoffDays("2026-10-25", "2026-10-31", [0], holidays).days; // Oct 25 is a Sunday
  const tiles = dayTiles(days, "2026-10-27", new Map([["2026-10-26", 3], ["2026-10-27", 2]]), 3);

  it("marks each kind of day and today", () => {
    expect(tiles.map((t) => t.kind)).toEqual(["rest", "work", "work", "work", "work", "work", "holiday"]);
    expect(tiles.filter((t) => t.today).map((t) => t.date)).toEqual(["2026-10-27"]);
  });

  it("counts attendance on working days only, and marks a day everyone is entered", () => {
    expect(tiles.map((t) => t.entered)).toEqual([null, 3, 2, 0, 0, 0, null]);
    expect(tiles.map((t) => t.done)).toEqual([false, true, false, false, false, false, false]);
  });

  it("marks attendance entered for days still to come as filled ahead, never done", () => {
    const filled = dayTiles(days, "2026-10-27", new Map([["2026-10-27", 3], ["2026-10-29", 3]]), 3);
    expect(filled.map((t) => t.ahead)).toEqual([false, false, false, false, true, false, false]);
    expect(filled[4].done).toBe(false);
    expect(filled[4].label).toBe("October 29 · 3 of 3 filled ahead");
    expect(filled[2].ahead).toBe(false); // today counts as happened
  });

  it("says what each day is", () => {
    expect(tiles[0].label).toBe("October 25 · Rest day");
    expect(tiles[2].label).toBe("October 27 · 2 of 3 entered");
    expect(tiles[6].label).toBe("October 31 · Halloween test");
  });

  it("shows only the schedule without attendance counts", () => {
    const schedule = dayTiles(days, "2026-10-27", null, 0);
    expect(schedule.map((t) => t.entered)).toEqual([null, null, null, null, null, null, null]);
    expect(schedule.some((t) => t.done || t.ahead)).toBe(false);
    expect(schedule.map((t) => t.label)).toEqual([
      "October 25 · Rest day",
      "October 26",
      "October 27",
      "October 28",
      "October 29",
      "October 30",
      "October 31 · Halloween test",
    ]);
  });
});

describe("emptyWorkDays", () => {
  const days = cutoffDays("2026-10-25", "2026-10-31", [0], []).days; // Oct 25 is a Sunday

  it("counts working days before today with nothing entered", () => {
    const tiles = dayTiles(days, "2026-10-29", new Map([["2026-10-26", 1]]), 1);
    expect(emptyWorkDays(tiles, "2026-10-29", 1)).toBe(2); // Oct 27 and 28
  });

  it("counts none when nobody is expected to attend, such as a lone separated employee", () => {
    const tiles = dayTiles(days, "2026-10-29", new Map(), 0);
    expect(emptyWorkDays(tiles, "2026-10-29", 0)).toBe(0);
  });
});

describe("enteredByDay", () => {
  it("counts each day's attendance among the given employees only", () => {
    const days = new Map([
      ["a", [{ work_date: "2026-10-26" }, { work_date: "2026-10-27" }]],
      ["b", [{ work_date: "2026-10-26" }]],
      ["gone", [{ work_date: "2026-10-26" }]],
    ]);
    expect(enteredByDay(days, ["a", "b"])).toEqual(new Map([["2026-10-26", 2], ["2026-10-27", 1]]));
  });
});

describe("checkCutoff", () => {
  const holidays: Holiday[] = [{ date: "2026-11-30", name: "Bonifacio Day", kind: "regular" }];
  const firstHalf = { id: "a", periodStart: "2026-11-01", periodEnd: "2026-11-15", payDay: "2026-11-20", payMonth: "2026-11-01", half: "first" as const };
  const context: { restDays: number[]; holidays: Holiday[]; others: OtherCutoff[] } = { restDays: [0], holidays, others: [firstHalf] };
  // The month and mark are what the form fills in, unless a test gives them.
  const check = (periodStart: string, periodEnd: string, payDay: string, others = context.others, mark?: { payMonth: string; half: CutoffHalf }) =>
    checkCutoff({ periodStart, periodEnd, payDay, ...(mark ?? suggestedHalf(periodStart, periodEnd)) }, { ...context, others });

  it("passes a cutoff that follows the last one, paid on a working day", () => {
    expect(check("2026-11-16", "2026-11-28", "2026-12-01")).toEqual({ errors: {}, warning: null });
  });

  it("refuses a pay day on a rest day, naming the day", () => {
    expect(check("2026-11-01", "2026-11-15", "2026-11-15", []).errors).toEqual({
      payDay: "Nov 15 is a Sunday rest day. Choose a working day.",
    });
    expect(check("2026-11-01", "2026-11-15", "2026-11-16", []).errors).toEqual({});
  });

  it("refuses a pay day on a holiday, naming the holiday", () => {
    expect(check("2026-11-16", "2026-11-28", "2026-11-30").errors.payDay).toBe("Nov 30 is Bonifacio Day. Choose a working day.");
  });

  it("refuses an end before the start, or more than 16 days", () => {
    expect(check("2026-11-20", "2026-11-18", "2026-11-20").errors.periodEnd).toBe("The period end can't be before the period start.");
    expect(check("2026-12-16", "2026-12-31", "2027-01-04").errors).toEqual({}); // exactly 16 days
    expect(check("2026-12-15", "2026-12-31", "2027-01-04").errors.periodEnd).toBe("A cutoff can't be longer than 16 days (Labor Code Art. 103).");
    expect(check("2026-12-01", "2026-12-31", "2027-01-04").errors.periodEnd).toBe("A cutoff can't be longer than 16 days (Labor Code Art. 103).");
  });

  it("refuses an overlap, under the field that falls inside the other cutoff", () => {
    expect(check("2026-11-10", "2026-11-25", "2026-11-26").errors).toEqual({ periodStart: "Those dates overlap another cutoff." });
    expect(check("2026-10-20", "2026-11-01", "2026-11-03").errors).toEqual({ periodEnd: "Those dates overlap another cutoff." });
  });

  it("keeps the pay day on or after the end, and within 16 days of it", () => {
    expect(check("2026-11-16", "2026-11-28", "2026-11-27").errors.payDay).toBe("The pay day can't be before the period end.");
    expect(check("2026-11-16", "2026-11-28", "2026-12-14", []).errors).toEqual({}); // 16 days after
    expect(check("2026-11-16", "2026-11-28", "2026-12-15", []).errors.payDay).toBe("The pay day must be within 16 days of the period end.");
  });

  it("warns about days no cutoff covers, without refusing", () => {
    expect(check("2026-11-17", "2026-11-28", "2026-12-01")).toEqual({ errors: {}, warning: "Nov 16 isn't in any cutoff." });
    expect(check("2026-11-18", "2026-11-28", "2026-12-01").warning).toBe("Nov 16–17 aren't in any cutoff.");
  });

  it("checks a changed cutoff against the others only, so its old dates don't clash", () => {
    const secondHalf = { id: "b", periodStart: "2026-11-16", periodEnd: "2026-11-30", payDay: "2026-12-04", payMonth: "2026-11-01", half: "month_end" as const };
    // Cutoff b moved to start a day later, b itself left out of `others`.
    expect(check("2026-11-17", "2026-11-28", "2026-12-01", [firstHalf])).toEqual({ errors: {}, warning: "Nov 16 isn't in any cutoff." });
    // Left in, it would overlap itself.
    expect(check("2026-11-17", "2026-11-28", "2026-12-01", [firstHalf, secondHalf]).errors).toMatchObject({ periodStart: "Those dates overlap another cutoff." });
  });

  it("allows one first and one second cutoff per month", () => {
    expect(check("2026-11-16", "2026-11-28", "2026-12-01", [firstHalf], { payMonth: "2026-11-01", half: "first" }).errors).toEqual({
      half: "November 2026 already has a first cutoff, Nov 1–15.",
    });
    // The same mark in another month is fine.
    expect(check("2026-11-16", "2026-11-28", "2026-12-01", [firstHalf], { payMonth: "2026-12-01", half: "first" }).errors).toEqual({});
  });

  it("refuses a first cutoff that doesn't end before the month end starts", () => {
    const monthEnd = { id: "b", periodStart: "2026-11-01", periodEnd: "2026-11-10", payDay: "2026-11-12", payMonth: "2026-11-01", half: "month_end" as const };
    expect(check("2026-11-12", "2026-11-25", "2026-11-26", [monthEnd], { payMonth: "2026-11-01", half: "first" }).errors).toEqual({
      periodEnd: "A first cutoff has to end before November 2026's second cutoff starts on Nov 1.",
    });
    // Swapped: a month end that starts before the first cutoff ends.
    expect(check("2026-10-25", "2026-10-31", "2026-11-03", [{ ...firstHalf, payMonth: "2026-10-01", periodStart: "2026-11-01", periodEnd: "2026-11-05", payDay: "2026-11-06" }], { payMonth: "2026-10-01", half: "month_end" }).errors).toEqual({
      periodStart: "A second cutoff has to start after October 2026's first cutoff ends on Nov 5.",
    });
  });

  it("keeps the pay day within 16 days of the previous cutoff's pay day (PAY-18)", () => {
    expect(check("2026-11-16", "2026-11-30", "2026-12-05").errors).toEqual({}); // 15 days after Nov 20
    expect(check("2026-11-16", "2026-11-28", "2026-12-07", [{ ...firstHalf, payDay: "2026-11-21" }]).errors).toEqual({}); // exactly 16
    expect(check("2026-11-16", "2026-11-30", "2026-12-08").errors.payDay).toBe(
      "The pay day can't be more than 16 days after the last one, November 20. Choose December 6 or earlier.",
    );
  });

  it("refuses a pay day that leaves the next cutoff's pay day more than 16 days later", () => {
    const next = { id: "b", periodStart: "2026-11-16", periodEnd: "2026-11-30", payDay: "2026-12-05", payMonth: "2026-11-01", half: "month_end" as const };
    expect(check("2026-11-01", "2026-11-15", "2026-11-19", [next]).errors).toEqual({}); // exactly 16
    expect(check("2026-11-01", "2026-11-15", "2026-11-18", [next]).errors.payDay).toBe(
      "The next cutoff is paid December 5, more than 16 days after this pay day. Choose a pay day from November 19.",
    );
  });

  it("has no pay interval for the first cutoff, or across a gap", () => {
    expect(check("2026-11-01", "2026-11-15", "2026-11-16", []).errors).toEqual({});
    // Starts a day after the day after Nov 15: a gap, so Nov 20 doesn't count.
    expect(check("2026-11-17", "2026-11-30", "2026-12-14").errors).toEqual({});
  });

  it("checks a cutoff that fills a gap against both sides", () => {
    const before = { id: "a", periodStart: "2026-10-16", periodEnd: "2026-10-31", payDay: "2026-11-05", payMonth: "2026-10-01", half: "month_end" as const };
    const after = { id: "c", periodStart: "2026-11-16", periodEnd: "2026-11-30", payDay: "2026-12-05", payMonth: "2026-11-01", half: "month_end" as const };
    expect(check("2026-11-01", "2026-11-15", "2026-11-20", [before, after]).errors).toEqual({});
    expect(check("2026-11-01", "2026-11-15", "2026-11-23", [before, after]).errors.payDay).toMatch(/after the last one, November 5/);
    expect(check("2026-11-01", "2026-11-15", "2026-11-18", [before, after]).errors.payDay).toMatch(/next cutoff is paid December 5/);
  });

  it("warns when a second cutoff has no first cutoff in its month", () => {
    expect(check("2026-12-16", "2026-12-31", "2027-01-04", [], { payMonth: "2026-12-01", half: "month_end" }).warning).toBe(
      "December 2026 has no first cutoff, so this cutoff takes all of its SSS, PhilHealth and Pag-IBIG.",
    );
  });
});

describe("suggestedHalf", () => {
  it("takes the period end's month, and first when the period starts by the 15th", () => {
    expect(suggestedHalf("2026-11-01", "2026-11-15")).toEqual({ payMonth: "2026-11-01", half: "first" });
    expect(suggestedHalf("2026-11-16", "2026-11-30")).toEqual({ payMonth: "2026-11-01", half: "month_end" });
    expect(suggestedHalf("2026-10-28", "2026-11-12")).toEqual({ payMonth: "2026-11-01", half: "month_end" });
    expect(suggestedHalf("2026-11-15", "2026-11-29")).toEqual({ payMonth: "2026-11-01", half: "first" });
  });

  it("predicts the start's month before the end is picked", () => {
    expect(suggestedHalf("2026-12-01")).toEqual({ payMonth: "2026-12-01", half: "first" });
    expect(suggestedHalf("2026-12-16", "")).toEqual({ payMonth: "2026-12-01", half: "month_end" });
  });
});

describe("cutoffGap", () => {
  it("measures from the latest cutoff before the start", () => {
    const others = [
      { id: "a", periodStart: "2026-10-01", periodEnd: "2026-10-15", payDay: "2026-10-20", payMonth: "2026-10-01", half: "first" as const },
      { id: "b", periodStart: "2026-10-16", periodEnd: "2026-10-30", payDay: "2026-11-05", payMonth: "2026-10-01", half: "month_end" as const },
    ];
    expect(cutoffGap("2026-11-02", others)).toBe("Oct 31 – Nov 1 aren't in any cutoff.");
    expect(cutoffGap("2026-10-31", others)).toBeNull();
    expect(cutoffGap("2026-10-01", [])).toBeNull();
  });
});

describe("pickCurrentCutoff", () => {
  const cutoffs = [
    { id: "a", period_start: "2026-10-01", period_end: "2026-10-15" },
    { id: "b", period_start: "2026-10-16", period_end: "2026-10-31" },
    { id: "c", period_start: "2026-11-16", period_end: "2026-11-30" },
  ];

  it("opens the cutoff that contains today", () => {
    expect(pickCurrentCutoff(cutoffs, "2026-10-20")?.id).toBe("b");
  });

  it("opens the next upcoming cutoff when none contains today", () => {
    expect(pickCurrentCutoff(cutoffs, "2026-11-05")?.id).toBe("c");
  });

  it("opens the most recent past cutoff when none is upcoming", () => {
    expect(pickCurrentCutoff(cutoffs, "2026-12-10")?.id).toBe("c");
    expect(pickCurrentCutoff([], "2026-12-10")).toBeUndefined();
  });
});

describe("sameHalfLastMonth", () => {
  const cut = (pay_month: string, half: CutoffHalf) => ({ pay_month, half });
  const all = [cut("2026-12-01", "first"), cut("2026-12-01", "month_end"), cut("2027-02-01", "first"), cut("2027-12-01", "month_end")];
  const pick = (pay_month: string, half: CutoffHalf) => sameHalfLastMonth({ pay_month, half }, all);

  it("finds the cutoff with the same mark last month, across years", () => {
    expect(pick("2027-01-01", "first")).toBe(all[0]);
    expect(pick("2027-01-01", "month_end")).toBe(all[1]);
    expect(pick("2027-03-01", "first")).toBe(all[2]);
    expect(pick("2028-01-01", "month_end")).toBe(all[3]);
  });

  it("finds nothing when last month has no cutoff with that mark", () => {
    expect(pick("2027-03-01", "month_end")).toBeNull();
    expect(pick("2027-06-01", "first")).toBeNull();
  });
});

describe("runMove", () => {
  it("words each move and marks the ones that go back", () => {
    expect(runMove("open", "in_review")).toEqual({ text: "Sent for review", back: false });
    expect(runMove("in_review", "approved")).toEqual({ text: "Approved", back: false });
    expect(runMove("approved", "locked")).toEqual({ text: "Locked", back: false });
    expect(runMove("in_review", "open")).toEqual({ text: "Sent back to Open", back: true });
    expect(runMove("approved", "in_review")).toEqual({ text: "Approval undone", back: true });
  });
});

describe("runSteps", () => {
  const ev = (from_status: "open" | "in_review" | "approved", to_status: "open" | "in_review" | "approved" | "locked", actor: string, created_at: string) => ({ from_status, to_status, actor, created_at });

  it("marks done, current and later steps, with who finished each", () => {
    const steps = runSteps("approved", [ev("in_review", "approved", "boss", "2026-11-03"), ev("open", "in_review", "clerk", "2026-11-02")]);
    expect(steps.map((s) => [s.step, s.state, s.finishedBy?.actor ?? null])).toEqual([
      ["open", "done", "clerk"],
      ["in_review", "done", "boss"],
      ["approved", "current", null],
      ["locked", "later", null],
    ]);
  });

  it("shows the latest pass after a send-back", () => {
    const steps = runSteps("in_review", [
      ev("open", "in_review", "clerk", "2026-11-04"),
      ev("in_review", "open", "boss", "2026-11-03"),
      ev("open", "in_review", "old-clerk", "2026-11-02"),
    ]);
    expect(steps[0]).toMatchObject({ state: "done", finishedBy: { actor: "clerk", created_at: "2026-11-04" } });
    expect(steps[1]!.state).toBe("current");
  });
});

describe("reviewBlocked", () => {
  it("blocks on attendance to check or waiting requests", () => {
    expect(reviewBlocked({ attendance: 1, requestsWaiting: 0 })).toBe(true);
    expect(reviewBlocked({ attendance: 0, requestsWaiting: 2 })).toBe(true);
  });
  it("allows when both are clear", () => {
    expect(reviewBlocked({ attendance: 0, requestsWaiting: 0 })).toBe(false);
  });
});
