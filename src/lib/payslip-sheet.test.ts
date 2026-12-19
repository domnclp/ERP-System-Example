import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import type { Payslip } from "./payslip";
import { payslipSheet } from "./payslip-sheet";

const d = (v: Decimal.Value) => new Decimal(v);
const zero = d(0);

function payslip(over: Partial<Payslip> = {}): Payslip {
  return {
    dailyRate: d(650),
    hourlyRate: d(81.25),
    overtimeByRate: [],
    overtimePay: zero,
    nightMinutes: 0,
    nightDifferentialPercent: d(10),
    nightDifferential: zero,
    regularNightMinutes: 0,
    regularNightDifferential: zero,
    rateChanged: false,
    daysWorked: 10,
    halfDays: 1,
    leaveDays: 0,
    sickLeaveDays: 0,
    paternityLeaveDays: 0,
    soloParentLeaveDays: 0,
    specialLeaveDays: 0,
    confidentialLeaveDays: 0,
    allocationDays: 0,
    maternityLeaveDays: 0,
    unusedLeaveDays: 0,
    otherBenefits: d(0),
    holidays: [{ date: "2026-11-30", name: "Bonifacio Day" }],
    premiumDays: 0,
    paidDays: d(11.5),
    gross: d(7475),
    earnings: null,
    basicPay: d(6825),
    baleDays: zero,
    bale: zero,
    sss: d(350),
    philhealth: d(187),
    pagibig: d(100),
    employmentType: "regular",
    notCovered: false,
    contributionHalf: "month_end",
    contributionBase: d(14950),
    philhealthBase: null,
    owes: null,
    firstTook: null,
    notTaken: null,
    contributionsTakenOn: null,
    contributionsWaitFor: null,
    maternityMonth: false,
    governmentLoans: [],
    payBasis: "daily",
    fixedDays: 0,
    notes: [],
    employer: { sss: zero, philhealth: zero, pagibig: zero, ec: zero },
    lateMinutes: 20,
    undertimeMinutes: 0,
    lateUndertime: zero,
    taxablePay: null,
    minimumWageEarner: false,
    yearEnd: null,
    withholdingTax: zero,
    deductions: d(637),
    adjustments: [],
    adjustmentTotal: zero,
    net: d(6838),
    approvedOvertimeMinutes: 0,
    blockers: [],
    warnings: [],
    finalPay: null,
    ...over,
  };
}

const employee = { employee_no: "E-001", first_name: "Juan", last_name: "Dela Cruz", name_extension: null, job_designation: "Truck Driver", departments: { name: "Logistics" } };
const line = <T extends { label: string }>(lines: T[], label: string) => lines.find((l) => l.label === label);

describe("payslipSheet", () => {
  it("heads final pay with the reason and last day of work, and nothing else (PAY-26)", () => {
    expect(payslipSheet(employee, payslip({ finalPay: { reason: "resigned", separatedOn: "2026-09-02" } })).heading).toBe("Final pay · Resigned · Last day of work: September 2, 2026");
    expect(payslipSheet(employee, payslip()).heading).toBeNull();
  });

  it("prices each earnings line at the one daily rate", () => {
    const s = payslipSheet(employee, payslip());
    expect(line(s.earnings, "Half days")).toMatchObject({ detail: "1 × 0.5 × ₱650.00", amount: "₱325.00" });
    expect(line(s.earnings, "Holidays")).toMatchObject({ detail: "1 × ₱650.00 (Bonifacio Day)", amount: "₱650.00" });
    expect(line(s.earnings, "Gross pay")).toMatchObject({ detail: "11.5 paid days", amount: "₱7,475.00", strong: true });
    expect(line(s.earnings, "Overtime")).toBeUndefined();
    expect(s.info[0]).toEqual({ label: "Employee", value: "Dela Cruz, Juan (E-001)" });
  });

  it("shows the regular-hours night differential only above ₱0 (D11)", () => {
    const label = "Night differential, regular hours";
    expect(line(payslipSheet(employee, payslip()).earnings, label)).toBeUndefined();
    expect(line(payslipSheet(employee, payslip({ regularNightMinutes: 240, regularNightDifferential: d("32.50") })).earnings, label)).toMatchObject({
      detail: "4 h after 10 PM in regular hours, 10% of the day's rate",
      amount: "₱32.50",
    });
  });

  it("shows a statutory leave line only when it has days (PAY-27)", () => {
    expect(line(payslipSheet(employee, payslip()).earnings, "Paternity leave")).toBeUndefined();
    expect(line(payslipSheet(employee, payslip({ paternityLeaveDays: 2 })).earnings, "Paternity leave")).toMatchObject({ detail: "2 × ₱650.00", amount: "₱1,300.00" });
    expect(line(payslipSheet(employee, payslip({ specialLeaveDays: 1 })).earnings, "Special leave for women")).toMatchObject({ detail: "1 × ₱650.00", amount: "₱650.00" });
    expect(line(payslipSheet(employee, payslip({ confidentialLeaveDays: 1 })).earnings, "Confidential leave")).toMatchObject({ detail: "1 × ₱650.00", amount: "₱650.00" });
    expect(line(payslipSheet(employee, payslip({ allocationDays: 2 })).earnings, "Maternity leave allocation")).toMatchObject({ detail: "2 × ₱650.00", amount: "₱1,300.00" });
    expect(line(payslipSheet(employee, payslip({ allocationDays: 2, unpaidAllocation: true })).earnings, "Maternity leave allocation")).toMatchObject({ detail: "2 days", amount: "₱0.00" });
    expect(line(payslipSheet(employee, payslip({ maternityLeaveDays: 2 })).earnings, "Maternity leave")).toMatchObject({ detail: "2 days", amount: "₱0.00" });
    expect(line(payslipSheet(employee, payslip()).earnings, "Sick leave")).toBeDefined();
  });

  it("shows one Fixed days line in place of the attendance lines on fixed pay (PAY-28)", () => {
    const fixed = payslip({
      payBasis: "fixed", fixedDays: 13, daysWorked: 0, halfDays: 0, holidays: [], lateMinutes: 0, paidDays: d(13), gross: d(8450),
      earnings: { fullDays: zero, halfDays: zero, paidLeave: zero, holidays: zero, premium: zero, overtime: zero, nightDifferential: zero, regularNightDifferential: zero, unusedLeave: zero, thirteenthMonth: zero, fixedDays: d(8450) },
    });
    expect(payslipSheet(employee, fixed).earnings).toEqual([
      { label: "Fixed days", detail: "13 × ₱650.00", amount: "₱8,450.00" },
      { label: "Gross pay", detail: "13 paid days", amount: "₱8,450.00", strong: true },
    ]);
  });

  it("leaves per-line amounts out when the rate changed in the cutoff", () => {
    const s = payslipSheet(employee, payslip({ rateChanged: true }));
    expect(line(s.earnings, "Days worked")?.amount).toBeUndefined();
    expect(line(s.earnings, "Gross pay")?.amount).toBe("₱7,475.00");
    expect(line(s.info, "Daily rate")?.value).toBe("₱650.00 (changed in this cutoff)");
  });

  it("shows late and undertime minutes, and marks ones saved before PAY-13 as not deducted", () => {
    expect(line(payslipSheet(employee, payslip({ lateUndertime: d(27.08) })).deductions, "Late / undertime")?.detail).toBe(
      "20m late, 0m undertime at the hourly rate",
    );
    expect(line(payslipSheet(employee, payslip()).deductions, "Late / undertime")?.detail).toBe("20m late, 0m undertime · not deducted");
    expect(line(payslipSheet(employee, payslip({ lateMinutes: 0 })).deductions, "Late / undertime")?.detail).toBeUndefined();
  });

  it("marks a negative net pay and lists adjustments with their total", () => {
    const s = payslipSheet(
      employee,
      payslip({ net: d(-50), adjustments: [{ amount: d(-200), reason: "Overpaid in Oct 1–15", kind: "other", taxable: false }], adjustmentTotal: d(-200) }),
    );
    expect(s.net).toEqual({ amount: "-₱50.00", negative: true });
    expect(s.adjustments).toEqual([
      { label: "Deducted", detail: "Overpaid in Oct 1–15", amount: "-₱200.00" },
      { label: "Total adjustments / others", amount: "-₱200.00", strong: true },
    ]);
  });

  it("shows an other benefit as its own line with its reason (PAY-23)", () => {
    const bonus = { amount: d(20000), reason: "Christmas bonus 2027", kind: "other_benefit" as const, taxable: false };
    expect(payslipSheet(employee, payslip({ adjustments: [bonus], adjustmentTotal: d(20000) })).adjustments[0]).toEqual({ label: "Other benefit", detail: "Christmas bonus 2027", amount: "₱20,000.00" });
  });

  it("labels retirement pay (PAY-26)", () => {
    const pay = { amount: d(204750), reason: "Retirement pay (RA 7641): 13 years × 22.5 days × ₱700.00", kind: "retirement_pay" as const, taxable: false };
    expect(payslipSheet(employee, payslip({ adjustments: [pay], adjustmentTotal: d(204750) })).adjustments[0].label).toBe("Retirement pay");
  });

  it("always shows adjustments / others, with a line saying there are none", () => {
    expect(payslipSheet(employee, payslip()).adjustments).toEqual([
      { label: "No adjustments / others", amount: "₱0.00", strong: true },
    ]);
  });

  it("says which cutoff takes a contribution, or why one waits", () => {
    const of = (label: string, over: Partial<Payslip>) => line(payslipSheet(employee, payslip(over)).deductions, label);
    expect(of("SSS", {})?.detail).toBeUndefined();
    expect(of("PhilHealth", { contributionHalf: "first", contributionsTakenOn: "Oct 16–31" })?.detail).toBe("Deducted on the second cutoff's pay");
    expect(of("SSS", { contributionsWaitFor: "Oct 1–15" })?.detail).toBe("Waits for Oct 1–15");
    // Saved before v12, when contractual pay took none.
    expect(of("SSS", { employmentType: "contractual", notCovered: true })?.detail).toBe("None for contractual");
    // Saved before the split: a first half took nothing.
    expect(of("SSS", { contributionHalf: null, contributionBase: null, contributionsTakenOn: "Oct 16–31" })?.detail).toBe("Deducted on the second cutoff's pay");
  });

  it("puts the notes under the deductions", () => {
    expect(payslipSheet(employee, payslip({ notes: ["Includes Pag-IBIG and SSS from the first cutoff."] })).notes).toEqual([
      "Includes Pag-IBIG and SSS from the first cutoff.",
    ]);
  });

  it("puts blockers before warnings", () => {
    const s = payslipSheet(employee, payslip({ blockers: ["No daily rate on Nov 3"], warnings: ["Bale is more than half the gross"] }));
    expect(s.notices).toEqual(["No daily rate on Nov 3", "Bale is more than half the gross"]);
  });
});
