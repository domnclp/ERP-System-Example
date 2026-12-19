import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { withholdingReturn, type ReturnEmployee } from "./withholding-return";
import { certificateFigures } from "./yearly";

const MONTHS = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}-01`);
const item = (r: ReturnType<typeof withholdingReturn>, no: number) => r.items.find((i) => i.no === no)!.amount.toFixed(2);
const noEarnings = { fullDays: "0", halfDays: "0", paidLeave: "0", holidays: "0", premium: "0", overtime: "0", nightDifferential: "0", regularNightDifferential: "0", unusedLeave: "0", thirteenthMonth: "0", fixedDays: "0" };

// A regular untaxed each cutoff: 11,050 gross less 1,105 contributions.
const regular = { gross: "11050.00", basicPay: "11050.00", adjustmentTotal: "0.00", sss: "552.50", philhealth: "552.50", pagibig: "0.00", withholdingTax: "0.00", taxablePay: "9945.00" };
// One cutoff a month at ₱100,000, ₱25,000 tax withheld.
const rich = { ...regular, gross: "100000.00", basicPay: "100000.00", sss: "0", philhealth: "0", pagibig: "0", taxablePay: "100000.00", withholdingTax: "25000.00" };
// A minimum wage earner's cutoff (PAY-14): 8,831 earned, 100 late, 600 contributions.
const mwe = {
  ...regular,
  gross: "8831.00",
  basicPay: "7417.50",
  sss: "300.00",
  philhealth: "200.00",
  pagibig: "100.00",
  taxablePay: "0.00",
  lateUndertime: "100.00",
  minimumWageEarner: true,
  earnings: { ...noEarnings, fullDays: "6450.00", halfDays: "322.50", paidLeave: "645.00", holidays: "645.00", premium: "193.50", overtime: "500.00", nightDifferential: "50.00", regularNightDifferential: "25.00" },
  adjustments: [],
};

const twice = <T,>(slip: T) => MONTHS.flatMap((payMonth) => [{ ...slip, payMonth }, { ...slip, payMonth }]);
const monthly = <T,>(slip: T) => MONTHS.map((payMonth) => ({ ...slip, payMonth }));
const upTo = (e: ReturnEmployee, month: string): ReturnEmployee => ({ ...e, payslips: e.payslips.filter((p) => p.payMonth <= month) });

describe("withholdingReturn", () => {
  it("puts a minimum wage earner's exempt pay in items 15, 16 and 19, with nothing taxable", () => {
    const r = withholdingReturn("2027-03-01", [upTo({ payslips: twice(mwe), thirteenthMonthPayment: null }, "2027-03-01")]);
    expect(r.employees).toBe(1);
    // Two cutoffs: (8,831 − 100 late) × 2.
    expect(item(r, 14)).toBe("17462.00");
    // (6,450 + 322.50 + 645 − 600 contributions − 100 late) × 2.
    expect(item(r, 15)).toBe("13435.00");
    // (645 + 193.50 + 500 + 50 + 25) × 2.
    expect(item(r, 16)).toBe("2827.00");
    expect(item(r, 19)).toBe("1200.00");
    expect(item(r, 20)).toBe("0.00");
    expect(item(r, 21)).toBe("17462.00");
    expect(item(r, 22)).toBe("0.00");
    // Item 23 is for employees other than minimum wage earners.
    expect(item(r, 23)).toBe("0.00");
    expect(item(r, 25)).toBe("0.00");
  });

  it("counts a 13th month under ₱90,000 in December, non-taxable", () => {
    const r = withholdingReturn("2027-12-01", [{ payslips: twice(regular), thirteenthMonthPayment: "22100.00" }]);
    expect(item(r, 14)).toBe("44200.00"); // 22,100 pay + 22,100 13th month
    expect(item(r, 17)).toBe("22100.00");
    expect(item(r, 19)).toBe("2210.00");
    expect(item(r, 22)).toBe("19890.00");
    expect(item(r, 20)).toBe("0.00");
    // No tax withheld all year: under the 0% bracket.
    expect(item(r, 23)).toBe("19890.00");
    expect(item(r, 24)).toBe("0.00");
    // Before December, the 13th month isn't paid yet.
    expect(item(withholdingReturn("2027-11-01", [{ payslips: twice(regular), thirteenthMonthPayment: "22100.00" }]), 17)).toBe("0.00");
  });

  it("taxes the 13th month and other benefits over ₱90,000 in the month it was paid", () => {
    // A ₱60,000 bonus in June, then a ₱50,000 13th month in December.
    const payslips = monthly(rich).map((p) => (p.payMonth === "2027-06-01" ? { ...p, adjustmentTotal: "60000.00", otherBenefits: "60000.00" } : p));
    const e = { payslips, thirteenthMonthPayment: "50000.00" };
    const june = withholdingReturn("2027-06-01", [upTo(e, "2027-06-01")]);
    expect(item(june, 17)).toBe("60000.00");
    expect(item(june, 22)).toBe("100000.00");
    const december = withholdingReturn("2027-12-01", [e]);
    expect(item(december, 14)).toBe("150000.00");
    expect(item(december, 17)).toBe("30000.00"); // up to ₱90,000 for the year
    expect(item(december, 22)).toBe("120000.00"); // 100,000 + the 20,000 over
    expect(item(december, 23)).toBe("0.00");
    expect(item(december, 25)).toBe("25000.00");
  });

  it("leaves up to 12 days of unused leave in de minimis", () => {
    const payslips = twice(regular).map((p, i) => (i === 23 ? { ...p, gross: "15300.00", unusedLeaveDays: 5, dailyRate: "850.00" } : p));
    const r = withholdingReturn("2027-12-01", [{ payslips, thirteenthMonthPayment: null }]);
    expect(item(r, 18)).toBe("4250.00");
    expect(item(r, 22)).toBe("19890.00");
  });

  it("counts a leaver's 13th month at final pay once, in the month paid", () => {
    const final = { ...regular, gross: "22100.00", earnings: { ...noEarnings, fullDays: "11050.00", thirteenthMonth: "11050.00" } };
    const payslips = [...twice(regular).filter((p) => p.payMonth < "2027-06-01"), { ...regular, payMonth: "2027-06-01" }, { ...final, payMonth: "2027-06-01" }];
    const r = withholdingReturn("2027-06-01", [{ payslips, thirteenthMonthPayment: null }]);
    expect(item(r, 14)).toBe("33150.00"); // 22,100 pay + 11,050 13th month
    expect(item(r, 17)).toBe("11050.00");
    expect(item(r, 22)).toBe("19890.00");
    // Gone by July.
    expect(withholdingReturn("2027-07-01", [{ payslips, thirteenthMonthPayment: null }]).employees).toBe(0);
  });

  it("adds up over 12 months to the year's certificate figures", () => {
    const bonus = monthly(rich).map((p) => (p.payMonth === "2027-06-01" ? { ...p, adjustmentTotal: "60000.00", otherBenefits: "60000.00" } : p));
    const leave = twice(regular).map((p, i) => (i === 23 ? { ...p, gross: "15300.00", unusedLeaveDays: 5, dailyRate: "850.00" } : p));
    const staff: ReturnEmployee[] = [
      { payslips: bonus, thirteenthMonthPayment: "100000.00" },
      { payslips: twice(mwe), thirteenthMonthPayment: "14835.00" },
      { payslips: leave, thirteenthMonthPayment: "22100.00" },
    ];
    const months = MONTHS.map((m) => withholdingReturn(m, staff.map((e) => upTo(e, m))));
    const year = (no: number) => months.reduce((t, r) => t.plus(item(r, no)), new Decimal(0)).toFixed(2);
    const certs = staff.map((e) => certificateFigures(e.payslips, e.thirteenthMonthPayment));
    const cert = (pick: (c: (typeof certs)[number]) => Decimal) => certs.reduce((t, c) => t.plus(pick(c)), new Decimal(0)).toFixed(2);
    expect(year(14)).toBe(cert((c) => c.gross.plus(c.adjustments).plus(c.thirteenth)));
    expect(year(15)).toBe(cert((c) => c.exempt.minimumWage));
    expect(year(16)).toBe(cert((c) => c.exempt.holiday.plus(c.exempt.overtime).plus(c.exempt.nightDifferential)));
    expect(year(17)).toBe(cert((c) => c.nonTaxableThirteenth));
    expect(year(18)).toBe(cert((c) => c.nonTaxableLeave));
    expect(year(19)).toBe(cert((c) => c.contributions));
    expect(year(22)).toBe(cert((c) => c.taxable));
    expect(year(25)).toBe(cert((c) => c.withheld));
  });

  it("shows adjustments and penalties as ₱0 for the accountant to fill in", () => {
    const r = withholdingReturn("2027-01-01", [upTo({ payslips: monthly(rich), thirteenthMonthPayment: null }, "2027-01-01")]);
    expect(r.items.map((i) => i.no)).toEqual(Array.from({ length: 23 }, (_, i) => i + 14));
    expect(r.items.filter((i) => i.fillIn).map((i) => i.no)).toEqual([26, 28, 29, 32, 33, 34]);
    expect([27, 31, 36].map((no) => item(r, no))).toEqual(["25000.00", "25000.00", "25000.00"]);
    expect(r.withheld.toFixed(2)).toBe("25000.00");
  });
});
