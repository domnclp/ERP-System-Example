import { describe, expect, it } from "vitest";
import { checkRate, nextRateStart, payBasisOn, rateOn, switchSettled, switchStarts } from "./rates";

const rates = [
  { dailyRate: "590.00", effectiveDate: "2025-01-01" },
  { dailyRate: "610.00", effectiveDate: "2026-01-01" },
];

describe("rateOn", () => {
  it("uses the rate in effect on the date", () => {
    const r = rateOn("2026-03-15", rates);
    expect(r?.dailyRate.toString()).toBe("610");
    expect(r?.effectiveDate).toBe("2026-01-01");
  });

  it("keeps the old rate for dates before a raise", () => {
    expect(rateOn("2025-12-31", rates)?.dailyRate.toString()).toBe("590");
  });

  it("applies a rate from its effective date itself", () => {
    expect(rateOn("2026-01-01", rates)?.dailyRate.toString()).toBe("610");
  });

  it("picks the latest rate regardless of row order", () => {
    const rows = [
      { dailyRate: "700", effectiveDate: "2026-06-01" },
      { dailyRate: "650", effectiveDate: "2026-03-01" },
    ];
    expect(rateOn("2026-07-01", rows)?.dailyRate.toString()).toBe("700");
    expect(rateOn("2026-04-01", rows)?.dailyRate.toString()).toBe("650");
  });

  it("returns null before any rate starts", () => {
    expect(rateOn("2024-12-31", rates)).toBeNull();
    expect(rateOn("2026-01-01", [])).toBeNull();
  });

  it("rounds stored values to the centavo", () => {
    expect(rateOn("2026-01-01", [{ dailyRate: 612.5, effectiveDate: "2026-01-01" }])?.dailyRate.toFixed(2)).toBe("612.50");
  });
});

describe("checkRate", () => {
  const cutoffs = [
    { periodStart: "2026-11-01", periodEnd: "2026-11-15", status: "approved" },
    { periodStart: "2026-11-16", periodEnd: "2026-11-30", status: "open" },
  ];
  const minimums = [{ dailyRate: "645", effectiveDate: "2026-01-01" }];
  const check = (dailyRate: string, effectiveDate: string) => checkRate({ dailyRate, effectiveDate }, { regular: true, cutoffs, minimums });

  it("starts a rate on an open cutoff's first day, or after the last cutoff", () => {
    expect(check("700", "2026-11-16")).toBeNull();
    expect(check("700", "2026-12-01")).toBeNull();
    expect(check("700", "2026-11-20")).toBe("A rate can't start in the middle of a cutoff. Start it on Dec 1, after the last cutoff.");
    expect(check("700", "2026-11-05")).toBe("A rate can't start in the middle of a cutoff. Start it on Nov 16, the next open cutoff's first day.");
    // An approved cutoff's first day is past: its pay is settled.
    expect(check("700", "2026-11-01")).toMatch(/^A rate can't start in the middle of a cutoff/);
  });

  it("lets a first rate start on any day of an open cutoff", () => {
    const first = (effectiveDate: string) => checkRate({ dailyRate: "700", effectiveDate }, { regular: true, cutoffs, minimums, first: true });
    expect(first("2026-11-20")).toBeNull();
    expect(first("2026-11-05")).toMatch(/^A rate can't start in the middle of a cutoff/);
  });

  it("keeps a regular's rate at or above the minimum wage, and lets a non-regular's go below (PAY-24)", () => {
    expect(check("645", "2026-12-01")).toBeNull();
    expect(check("610", "2026-12-01")).toBe("A regular's daily rate can't be below the ₱645.00 minimum wage.");
    expect(checkRate({ dailyRate: "610", effectiveDate: "2026-12-01" }, { regular: false, cutoffs, minimums })).toBeNull();
  });

  it("finds the next day a rate can start", () => {
    expect(nextRateStart("2026-11-10", cutoffs)).toBe("2026-11-16");
    expect(nextRateStart("2026-11-17", cutoffs)).toBe("2026-12-01");
    expect(nextRateStart("2027-01-05", cutoffs)).toBe("2027-01-05");
  });
});

describe("payBasisOn", () => {
  const rows = [
    { basis: "fixed" as const, startDate: "2026-12-01" },
    { basis: "daily" as const, startDate: "2027-03-01" },
  ];

  it("is daily pay with no switch, and before the first one", () => {
    expect(payBasisOn("2026-12-01", [])).toBe("daily");
    expect(payBasisOn("2026-11-30", rows)).toBe("daily");
  });

  it("uses the latest switch on or before the date, in any row order", () => {
    expect(payBasisOn("2026-12-01", rows)).toBe("fixed");
    expect(payBasisOn("2027-02-28", [...rows].reverse())).toBe("fixed");
    expect(payBasisOn("2027-03-01", rows)).toBe("daily");
  });
});

describe("switchStarts", () => {
  const cutoffs = [
    { periodStart: "2026-11-16", periodEnd: "2026-11-30", status: "approved" },
    { periodStart: "2026-12-01", periodEnd: "2026-12-15", status: "open" },
    { periodStart: "2026-12-16", periodEnd: "2026-12-31", status: "open" },
  ];

  it("offers each Open cutoff's first day, then the day after the last cutoff", () => {
    expect(switchStarts("", cutoffs)).toEqual(["2026-12-01", "2026-12-16", "2027-01-01"]);
  });

  it("offers only days after the latest switch", () => {
    expect(switchStarts("2026-12-01", cutoffs)).toEqual(["2026-12-16", "2027-01-01"]);
    expect(switchStarts("2027-01-01", cutoffs)).toEqual([]);
  });

  it("skips an open cutoff before one that's past Open", () => {
    const late = [{ periodStart: "2026-11-01", periodEnd: "2026-11-15", status: "open" }, ...cutoffs];
    expect(switchStarts("", late)).toEqual(["2026-12-01", "2026-12-16", "2027-01-01"]);
  });

  it("offers nothing with no cutoffs, since nothing says where one starts", () => {
    expect(switchStarts("", [])).toEqual([]);
  });
});

describe("switchSettled", () => {
  const cutoffs = [
    { periodStart: "2026-12-01", periodEnd: "2026-12-15", status: "approved" },
    { periodStart: "2026-12-16", periodEnd: "2026-12-31", status: "in_review" },
    { periodStart: "2027-01-01", periodEnd: "2027-01-15", status: "open" },
  ];
  const fixed = { basis: "fixed" as const, startDate: "2026-12-01" };
  const daily = { basis: "daily" as const, startDate: "2026-12-16" };

  it("is settled once an approved or locked cutoff was paid with it", () => {
    expect(switchSettled(fixed, [fixed], cutoffs)).toBe(true);
    expect(switchSettled(fixed, [fixed], [{ ...cutoffs[0], status: "locked" }])).toBe(true);
  });

  it("is held while a cutoff paid with it is In review", () => {
    expect(switchSettled(daily, [fixed, daily], cutoffs)).toBe(true);
  });

  it("isn't settled by an Open cutoff", () => {
    const later = { basis: "fixed" as const, startDate: "2027-01-01" };
    expect(switchSettled(later, [fixed, daily, later], cutoffs)).toBe(false);
  });

  it("isn't settled by a cutoff paid with a later switch", () => {
    const later = { basis: "fixed" as const, startDate: "2026-11-16" };
    expect(switchSettled(later, [later, fixed], cutoffs)).toBe(false);
  });
});
