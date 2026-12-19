import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { noEntriesSentence, payslipYears } from "./employee-record";

const slip = (payMonth: string, periodStart: string, periodEnd: string, gross: string, net: string, over = {}) => ({
  payMonth, periodStart, periodEnd,
  payslip: {
    daysWorked: 12, halfDays: 0, lateMinutes: 0, undertimeMinutes: 0, approvedOvertimeMinutes: 0, gross: new Decimal(gross), net: new Decimal(net),
    leaveDays: 0, sickLeaveDays: 0, paternityLeaveDays: 0, soloParentLeaveDays: 0, specialLeaveDays: 0, confidentialLeaveDays: 0, allocationDays: 0, maternityLeaveDays: 0,
    ...over,
  },
});

describe("payslipYears (REC-9)", () => {
  it("makes one group per year, oldest first, with cutoffs in order and no year in their names", () => {
    const years = payslipYears([
      slip("2026-01-01", "2026-01-16", "2026-01-31", "2", "2"),
      slip("2025-12-01", "2025-12-01", "2025-12-15", "1", "1"),
      slip("2026-01-01", "2026-01-01", "2026-01-15", "2", "2"),
    ]);
    expect(years.map((y) => [y.year, y.lines.map((l) => l.label)])).toEqual([["2025", ["Dec 1–15"]], ["2026", ["Jan 1–15", "Jan 16–31"]]]);
  });

  it("counts a cutoff that crosses the new year in its pay month's year", () => {
    const years = payslipYears([slip("2026-01-01", "2025-12-29", "2026-01-11", "1", "1")]);
    expect(years.map((y) => [y.year, y.lines[0]!.label])).toEqual([["2026", "Dec 29 – Jan 11"]]);
  });

  it("totals each column of the year, to the centavo", () => {
    const [y] = payslipYears([
      slip("2026-01-01", "2026-01-01", "2026-01-15", "7302.21", "6589.71", { halfDays: 1, lateMinutes: 10, undertimeMinutes: 4, leaveDays: 1, sickLeaveDays: 2 }),
      slip("2026-01-01", "2026-01-16", "2026-01-31", "8635.31", "-0.10", { approvedOvertimeMinutes: 60 }),
    ]);
    expect(y!.lines[0]).toMatchObject({ leaveDays: 3, lateMinutes: 14 });
    expect(y!.total).toMatchObject({ label: "Total for 2026", daysWorked: 24, halfDays: 1, leaveDays: 3, lateMinutes: 14, overtimeMinutes: 60 });
    expect([y!.total.gross.toFixed(2), y!.total.net.toFixed(2)]).toEqual(["15937.52", "6589.61"]);
  });

  it("has no years without payslips", () => expect(payslipYears([])).toEqual([]));
});

describe("noEntriesSentence (REC-9)", () => {
  it("names the sections in one sentence", () => {
    expect(noEntriesSentence(["Maternity leave", "Deliveries", "Previous employer pay"])).toBe("Maternity leave, deliveries and previous employer pay.");
    expect(noEntriesSentence(["Maternity leave", "Deliveries"])).toBe("Maternity leave and deliveries.");
    expect(noEntriesSentence(["Adjustments"])).toBe("Adjustments.");
  });
  it("says nothing when every section has rows", () => expect(noEntriesSentence([])).toBeNull());
});
