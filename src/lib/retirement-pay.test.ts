import { describe, expect, it } from "vitest";
import { PAST_65, retirementPay } from "./retirement-pay";

// Born on Aug 5, 1965: 61 on a last day of work in August 2026.
const born = "1965-08-05";
const run = (over: Partial<Parameters<typeof retirementPay>[0]>) =>
  retirementPay({ birthDate: born, hireDate: "2014-01-06", lastDay: "2026-08-05", dailyRate: "700", ...over });

describe("retirementPay (RA 7641, PAY-26)", () => {
  it("pays 22.5 days a year: 12 years 7 months at ₱700 gives ₱204,750", () => {
    const r = run({});
    expect(r).toMatchObject({ qualifies: true, years: 13 });
    if (!r.qualifies) throw new Error("should qualify");
    expect(r.dailyRate.toFixed(2)).toBe("700.00");
    expect(r.amount.toFixed(2)).toBe("204750.00");
  });

  it("counts 6 months or more as a whole year, and needs 5 years after that", () => {
    expect(run({ hireDate: "2022-01-06" })).toMatchObject({ qualifies: true, years: 5 }); // 4 years 7 months
    expect(run({ hireDate: "2022-02-06" })).toMatchObject({ qualifies: true, years: 5 }); // 4 years 6 months
    expect(run({ hireDate: "2022-03-06" })).toEqual({ qualifies: false, reason: "Less than 5 years" }); // 4 years 5 months
  });

  it("qualifies at exactly 60 and exactly 65 on the last day of work", () => {
    expect(run({ birthDate: "1966-08-05" }).qualifies).toBe(true);
    expect(run({ birthDate: "1961-08-05" }).qualifies).toBe(true);
  });

  it("refuses under 60", () => {
    expect(run({ birthDate: "1966-08-06" })).toEqual({ qualifies: false, reason: "Under 60" }); // 59
  });

  it("pays past 65, with a note: 66 with 20 years at ₱700 gives ₱315,000", () => {
    expect(run({ birthDate: "1961-08-05" })).toMatchObject({ note: null }); // exactly 65
    const r = run({ birthDate: "1960-08-05", hireDate: "2006-08-07" });
    expect(r).toMatchObject({ qualifies: true, years: 20, note: PAST_65 });
    expect(r.qualifies && r.amount.toFixed(2)).toBe("315000.00");
    expect(run({ birthDate: "1961-08-04" })).toMatchObject({ qualifies: true, note: PAST_65 }); // 65 and a day
  });

  it("says what's missing", () => {
    expect(run({ birthDate: null })).toEqual({ qualifies: false, reason: "Birthday not set" });
    expect(run({ hireDate: null })).toEqual({ qualifies: false, reason: "Hire date not set" });
    expect(run({ dailyRate: null })).toEqual({ qualifies: false, reason: "No daily rate on the cutoff's last day" });
  });

  it("rounds the amount half-up to the centavo", () => {
    // 22.5 × ₱645.01 × 13 = ₱188,665.425
    const r = run({ dailyRate: "645.01" });
    expect(r.qualifies && r.amount.toFixed(2)).toBe("188665.43");
  });
});
