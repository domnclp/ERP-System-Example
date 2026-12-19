import { describe, expect, it } from "vitest";
import { contributionBasis, contributionFor, loanPayments, loanRemittanceFigures, monthChecks, remittanceFigures, remitsFor, tableOn, type ContributionTable } from "./contributions";

// The shapes the migration seeds, cut down to the rows these tests reach.
const SSS: ContributionTable = {
  agency: "sss",
  effectiveDate: "2025-01-01",
  rows: [
    { from: 0, to: 5249.99, employee: { kind: "fixed", value: 250 }, employer: { kind: "fixed", value: 500 }, ec: 10 },
    { from: 5250, to: 5749.99, employee: { kind: "fixed", value: 275 }, employer: { kind: "fixed", value: 550 }, ec: 10 },
    { from: 24750, to: 25249.99, employee: { kind: "fixed", value: 1250 }, employer: { kind: "fixed", value: 2500 }, ec: 30 },
    { from: 34750, to: null, employee: { kind: "fixed", value: 1750 }, employer: { kind: "fixed", value: 3500 }, ec: 30 },
  ],
};
const PHILHEALTH: ContributionTable = {
  agency: "philhealth",
  effectiveDate: "2024-01-01",
  rows: [
    { from: 0, to: 9999.99, employee: { kind: "fixed", value: 250 }, employer: { kind: "fixed", value: 250 }, ec: 0 },
    { from: 10000, to: 99999.99, employee: { kind: "percent", value: 2.5 }, employer: { kind: "percent", value: 2.5 }, ec: 0 },
    { from: 100000, to: null, employee: { kind: "fixed", value: 2500 }, employer: { kind: "fixed", value: 2500 }, ec: 0 },
  ],
};
const PAGIBIG: ContributionTable = {
  agency: "pagibig",
  effectiveDate: "2024-02-01",
  rows: [
    { from: 0, to: 1500, employee: { kind: "percent", value: 1 }, employer: { kind: "percent", value: 2 }, ec: 0 },
    { from: 1500.01, to: 10000, employee: { kind: "percent", value: 2 }, employer: { kind: "percent", value: 2 }, ec: 0 },
    { from: 10000.01, to: null, employee: { kind: "fixed", value: 200 }, employer: { kind: "fixed", value: 200 }, ec: 0 },
  ],
};

const amounts = (c: ReturnType<typeof contributionFor>) => c && [c.employee.toFixed(2), c.employer.toFixed(2), c.ec.toFixed(2)];

describe("contributionFor", () => {
  it("gives the ₱25,000 example's shares: SSS ₱1,250, PhilHealth ₱625, Pag-IBIG ₱200", () => {
    expect(amounts(contributionFor(SSS, 25000))).toEqual(["1250.00", "2500.00", "30.00"]);
    expect(amounts(contributionFor(PHILHEALTH, 25000))).toEqual(["625.00", "625.00", "0.00"]);
    expect(amounts(contributionFor(PAGIBIG, 25000))).toEqual(["200.00", "200.00", "0.00"]);
  });

  it("puts pay on a bracket's edge in the right bracket", () => {
    expect(contributionFor(SSS, 5249.99)?.employee.toFixed(2)).toBe("250.00");
    expect(contributionFor(SSS, 5250)?.employee.toFixed(2)).toBe("275.00");
    // Pay is rounded to the centavo first, so it can't fall between two rows.
    expect(contributionFor(SSS, 5249.996)?.employee.toFixed(2)).toBe("275.00");
    expect(amounts(contributionFor(PAGIBIG, 1500))).toEqual(["15.00", "30.00", "0.00"]);
    expect(contributionFor(PAGIBIG, 1500.01)?.employee.toFixed(2)).toBe("30.00");
  });

  it("caps at the top bracket and floors at the bottom one", () => {
    expect(contributionFor(SSS, 90000)?.employee.toFixed(2)).toBe("1750.00");
    expect(contributionFor(PHILHEALTH, 250000)?.employee.toFixed(2)).toBe("2500.00");
    expect(contributionFor(PHILHEALTH, 4000)?.employee.toFixed(2)).toBe("250.00");
  });

  it("rounds a percent share half up to the centavo", () => {
    // 2.5% of 12,345.67 = 308.64175
    expect(contributionFor(PHILHEALTH, 12345.67)?.employee.toFixed(2)).toBe("308.64");
    // 2.5% of 12,345.70 = 308.6425
    expect(contributionFor(PHILHEALTH, 12345.7)?.employee.toFixed(2)).toBe("308.64");
    // 2.5% of 12,345.90 = 308.6475
    expect(contributionFor(PHILHEALTH, 12345.9)?.employee.toFixed(2)).toBe("308.65");
  });

  it("is null when no row covers the pay", () => {
    expect(contributionFor({ ...SSS, rows: SSS.rows.slice(1) }, 1000)).toBeNull();
  });
});

describe("tableOn", () => {
  it("picks the latest table started on or before the date", () => {
    const next = { ...SSS, effectiveDate: "2027-01-01" };
    expect(tableOn("2026-12-31", "sss", [SSS, next])).toBe(SSS);
    expect(tableOn("2027-01-15", "sss", [SSS, next])).toBe(next);
    expect(tableOn("2024-12-31", "sss", [SSS, next])).toBeNull();
    expect(tableOn("2026-12-31", "pagibig", [SSS])).toBeNull();
  });
});

describe("remitsFor (PAY-4)", () => {
  it("lists a covered month, and a non-regular only with a loan", () => {
    expect(remitsFor([{ notCovered: true, governmentLoans: [] }, { notCovered: false, governmentLoans: [] }])).toBe(true);
    expect(remitsFor([{ notCovered: true, governmentLoans: [] }])).toBe(false);
    expect(remitsFor([{ notCovered: true, governmentLoans: [{}] }])).toBe(true);
  });
});

describe("remittanceFigures", () => {
  it("adds both shares and SSS EC per agency, to the centavo", () => {
    const r = remittanceFigures([
      { sss: "1250.00", philhealth: "625.00", pagibig: "200.00", employer: { sss: "2500.00", philhealth: "625.00", pagibig: "200.00", ec: "30.00" } },
      { sss: "400.00", philhealth: "250.00", pagibig: "164.70", employer: { sss: "800.00", philhealth: "250.00", pagibig: "164.70", ec: "10.00" } },
      // Off month-end: nothing taken.
      { sss: "0.00", philhealth: "0.00", pagibig: "0.00", employer: { sss: "0.00", philhealth: "0.00", pagibig: "0.00", ec: "0.00" } },
    ]);
    expect(Object.values(r.sss).map((m) => m.toFixed(2))).toEqual(["1650.00", "0.00", "3300.00", "40.00", "4990.00"]);
    expect(Object.values(r.philhealth).map((m) => m.toFixed(2))).toEqual(["875.00", "0.00", "875.00", "0.00", "1750.00"]);
    expect(r.pagibig.total.toFixed(2)).toBe("729.40");
    expect([r.sss, r.philhealth, r.pagibig].map((a) => a.coveredByEmployer.toFixed(2))).toEqual(["0.00", "0.00", "0.00"]);
  });

  it("bills the full employee share and shows what pay couldn't cover as covered by employer", () => {
    // Rosa: the month owes SSS ₱500; her second cutoff took ₱375 and couldn't take ₱125.
    const r = remittanceFigures([
      { sss: "0.00", philhealth: "0.00", pagibig: "0.00", employer: { sss: "0.00", philhealth: "0.00", pagibig: "0.00", ec: "0.00" } },
      {
        sss: "375.00", philhealth: "250.00", pagibig: "100.00",
        employer: { sss: "1000.00", philhealth: "250.00", pagibig: "100.00", ec: "10.00" },
        notTaken: { sss: "125.00", philhealth: "0.00", pagibig: "0.00" },
      },
    ]);
    expect(Object.fromEntries(Object.entries(r.sss).map(([k, m]) => [k, m.toFixed(2)]))).toEqual({
      employee: "500.00", coveredByEmployer: "125.00", employer: "1000.00", ec: "10.00", total: "1510.00",
    });
    expect(r.philhealth.coveredByEmployer.toFixed(2)).toBe("0.00");
    expect(r.philhealth.total.toFixed(2)).toBe("500.00");
  });
});

describe("loanRemittanceFigures (PAY-4, PAY-21)", () => {
  const line = (kind: "sss_salary" | "sss_calamity" | "pagibig_multi_purpose", amount: string, notTaken = "0.00") => ({ kind, amount, notTaken });
  const show = (r: ReturnType<typeof loanRemittanceFigures>) => r.map((l) => [l.kind, l.taken.toFixed(2), l.notTaken.toFixed(2)]);

  it("adds each kind's payments across the month's payslips, in the kinds' order", () => {
    // Lito's month: ₱600 and ₱600 of an SSS salary loan, a Pag-IBIG loan and an SSS calamity loan.
    expect(show(loanRemittanceFigures([
      { governmentLoans: [line("pagibig_multi_purpose", "450.00"), line("sss_salary", "600.00")] },
      { governmentLoans: [line("sss_salary", "600.00"), line("pagibig_multi_purpose", "450.00"), line("sss_calamity", "250.00")] },
    ]))).toEqual([["sss_salary", "1200.00", "0.00"], ["sss_calamity", "250.00", "0.00"], ["pagibig_multi_purpose", "900.00", "0.00"]]);
  });

  it("keeps what wasn't taken apart from what was", () => {
    expect(show(loanRemittanceFigures([
      { governmentLoans: [line("sss_salary", "425.00")] },
      { governmentLoans: [line("sss_salary", "425.00", "350.00")] },
    ]))).toEqual([["sss_salary", "850.00", "350.00"]]);
  });

  it("has nothing for a month with no government loans, or payslips saved before them", () => {
    expect(loanRemittanceFigures([{ governmentLoans: [] }, { governmentLoans: [] }])).toEqual([]);
    expect(loanRemittanceFigures([])).toEqual([]);
  });
});

describe("loanPayments (PAY-4, PAY-21)", () => {
  const line = (id: string, kind: "sss_salary" | "pagibig_calamity" | "pagibig_multi_purpose", amount: string, notTaken = "0.00") => ({ id, kind, amount, notTaken });
  const show = (r: ReturnType<typeof loanPayments>) => r.map((l) => [l.id, l.kind, l.taken.toFixed(2), l.notTaken.toFixed(2)]);

  it("adds each loan's payments across the month's payslips, two loans of one kind apart, in the kinds' order", () => {
    expect(show(loanPayments([
      { governmentLoans: [line("b", "pagibig_multi_purpose", "450.00"), line("c", "pagibig_multi_purpose", "300.00"), line("a", "sss_salary", "600.00")] },
      { governmentLoans: [line("a", "sss_salary", "600.00"), line("b", "pagibig_multi_purpose", "450.00", "50.00"), line("c", "pagibig_multi_purpose", "300.00"), line("d", "pagibig_calamity", "250.00")] },
    ]))).toEqual([
      ["a", "sss_salary", "1200.00", "0.00"],
      ["b", "pagibig_multi_purpose", "900.00", "50.00"],
      ["c", "pagibig_multi_purpose", "600.00", "0.00"],
      ["d", "pagibig_calamity", "250.00", "0.00"],
    ]);
  });

  it("has nothing for a month with no government loans", () => {
    expect(loanPayments([{ governmentLoans: [] }])).toEqual([]);
  });
});

describe("monthChecks", () => {
  const cut = (id: string, half: "first" | "month_end", status = "approved", pay_month = "2027-02-01") => ({ id, period_start: "", period_end: "", status, pay_month, half });

  it("finds a first cutoff's missing second cutoff", () => {
    const first = cut("a", "first", "open");
    expect(monthChecks(first, [first]).missingMonthEnd).toBe("2027-02-01");
    expect(monthChecks(first, [first, cut("b", "month_end", "open")]).missingMonthEnd).toBe(null);
    expect(monthChecks(first, [first, cut("b", "month_end", "open", "2027-03-01")]).missingMonthEnd).toBe("2027-02-01");
    const monthEnd = cut("b", "month_end", "open");
    expect(monthChecks(monthEnd, [monthEnd]).missingMonthEnd).toBe(null);
  });

  it("holds a second cutoff back for its month's first cutoff only", () => {
    const month = [cut("a", "month_end", "open", "2027-01-01"), cut("b", "first", "in_review"), cut("c", "month_end", "open")];
    expect(monthChecks(month[2]!, month).earlierUnapproved.map((c) => c.id)).toEqual(["b"]);
    expect(monthChecks(month[2]!, [{ ...month[1]!, status: "approved" }, month[2]!]).earlierUnapproved).toEqual([]);
    expect(monthChecks(month[1]!, month).earlierUnapproved).toEqual([]);
  });
});

describe("contributionBasis", () => {
  const money = (v: { toFixed: (n: number) => string }) => `₱${v.toFixed(2)}`;
  it("names the bracket for a fixed share", () => {
    expect(contributionBasis(SSS, 24800, money)).toBe("₱24800.00 base, bracket ₱24750.00–₱25249.99");
    expect(contributionBasis(SSS, 40000, money)).toBe("₱40000.00 base, bracket ₱34750.00 and up");
  });
  it("shows the percent for a percent share", () => {
    expect(contributionBasis(PHILHEALTH, 25000, money)).toBe("2.5% × ₱25000.00 base");
  });
  it("is null when no row covers the pay", () => {
    expect(contributionBasis({ ...SSS, rows: [] }, 25000, money)).toBeNull();
  });
});
