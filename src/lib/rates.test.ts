import { describe, expect, it } from "vitest";
import { checkRate, nextRateStart, rateOn } from "./rates";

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
  const check = (dailyRate: string, effectiveDate: string) => checkRate({ dailyRate, effectiveDate }, { cutoffs, minimums });

  it("starts a rate on an open cutoff's first day, or after the last cutoff", () => {
    expect(check("700", "2026-11-16")).toBeNull();
    expect(check("700", "2026-12-01")).toBeNull();
    expect(check("700", "2026-11-20")).toBe("A rate can't start in the middle of a cutoff. Start it on Dec 1, after the last cutoff.");
    expect(check("700", "2026-11-05")).toBe("A rate can't start in the middle of a cutoff. Start it on Nov 16, the next open cutoff's first day.");
    // An approved cutoff's first day is past: its pay is settled.
    expect(check("700", "2026-11-01")).toMatch(/^A rate can't start in the middle of a cutoff/);
  });

  it("lets a first rate start on any day of an open cutoff", () => {
    const first = (effectiveDate: string) => checkRate({ dailyRate: "700", effectiveDate }, { cutoffs, minimums, first: true });
    expect(first("2026-11-20")).toBeNull();
    expect(first("2026-11-05")).toMatch(/^A rate can't start in the middle of a cutoff/);
  });

  it("keeps every rate at or above the minimum wage (PAY-24)", () => {
    expect(check("645", "2026-12-01")).toBeNull();
    expect(check("610", "2026-12-01")).toBe("A daily rate can't be below the ₱645.00 minimum wage.");
  });

  it("finds the next day a rate can start", () => {
    expect(nextRateStart("2026-11-10", cutoffs)).toBe("2026-11-16");
    expect(nextRateStart("2026-11-17", cutoffs)).toBe("2026-12-01");
    expect(nextRateStart("2027-01-05", cutoffs)).toBe("2027-01-05");
  });
});
