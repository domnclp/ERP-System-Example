import { describe, expect, it } from "vitest";
import { GOVERNMENT_LOAN_KINDS, monthsLeft } from "./government-loans";

describe("monthsLeft", () => {
  const loan = { firstMonth: "2026-12-01", lastMonth: "2027-11-01" };

  it("counts every month before the loan starts", () => {
    expect(monthsLeft(loan, "2026-11-27")).toBe(12);
  });

  it("counts this month while it runs", () => {
    expect(monthsLeft(loan, "2026-12-15")).toBe(12);
    expect(monthsLeft(loan, "2027-11-30")).toBe(1);
  });

  it("is 0 once the last month is past", () => {
    expect(monthsLeft(loan, "2027-12-01")).toBe(0);
  });
});

it("each kind names its agency", () => {
  expect(GOVERNMENT_LOAN_KINDS.sss_calamity.agency).toBe("sss");
  expect(GOVERNMENT_LOAN_KINDS.pagibig_multi_purpose.agency).toBe("pagibig");
});
