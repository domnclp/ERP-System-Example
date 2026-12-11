import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import { movingAverages, type CostLine } from "./inventory";
import { formatUnitCost, shownUnitCost, yearEndList, yearEndTotals, yearEndYear } from "./year-end";

describe("yearEndYear", () => {
  it("is this year in December", () => {
    expect(yearEndYear("2027-12-01")).toBe(2027);
    expect(yearEndYear("2027-12-31")).toBe(2027);
  });

  it("is last year in January", () => {
    expect(yearEndYear("2028-01-02")).toBe(2027);
    expect(yearEndYear("2028-01-31")).toBe(2027);
  });

  it("is none in the other months", () => {
    expect(yearEndYear("2027-11-30")).toBeNull();
    expect(yearEndYear("2028-02-01")).toBeNull();
    expect(yearEndYear("2027-06-15")).toBeNull();
  });
});

describe("yearEndList and yearEndTotals", () => {
  const line = (id: string, kind: string, movedOn: string, quantity: string, lineTotal: string | null = null): CostLine =>
    ({ id, movementId: `m${id}`, linkedId: null, kind, movedOn, recordedAt: `${movedOn}T08:00:00Z`, quantity, lineTotal });
  const item = (id: string, stockroom: "Office" | "Materials", lines: CostLine[], archived = false) =>
    ({ id, label: `Item ${id}`, unit: "piece", stockroom, archived, rows: movingAverages(lines) });

  const items = [
    // 10 at 10.00 and 20 at 11.50, then 5 out in December and 4 more in January: 25 at Dec 31.
    item("bond", "Office", [
      line("1", "Receipt", "2027-03-01", "10", "100.00"), line("2", "Receipt", "2027-06-01", "20", "230.00"),
      line("3", "Release", "2027-12-10", "-5"), line("4", "Release", "2028-01-05", "-4"),
    ]),
    // All 7 released before the year ends.
    item("pen", "Office", [line("5", "Receipt", "2027-02-01", "7", "70.00"), line("6", "Release", "2027-11-01", "-7")]),
    // 3 at 1/3 each: the average isn't rounded, the total is half-up to the centavo.
    item("bolt", "Materials", [line("7", "Receipt", "2027-05-01", "3", "1.00")]),
    // An opening balance with no unit cost.
    item("tarp", "Materials", [line("8", "Adjustment", "2027-01-04", "12")]),
    // Bought in January: no stock at Dec 31.
    item("nut", "Materials", [line("9", "Receipt", "2028-01-03", "50", "25.00")]),
    // Archived at 0: not a warning.
    item("old", "Materials", [line("10", "Receipt", "2027-01-05", "2", "4.00"), line("11", "Write-off", "2027-02-01", "-2")], true),
  ];
  const list = yearEndList(items, 2027);

  it("lists each item with stock at Dec 31 at its average then", () => {
    expect(list.lines.map((l) => [l.itemId, l.stockroom, l.quantity, l.unitCost && new Decimal(l.unitCost).toFixed(4), l.totalCost])).toEqual([
      ["bond", "Office", "25", "11.0000", "275.00"],
      ["bolt", "Materials", "3", "0.3333", "1.00"],
      ["tarp", "Materials", "12", null, "0.00"],
    ]);
    expect(list.lines[0]).toMatchObject({ item: "Item bond", unit: "piece" });
  });

  it("warns of active items at 0 and of stock with no unit cost", () => {
    expect(list.atZero.map((i) => i.id)).toEqual(["pen", "nut"]);
    expect(list.noCost.map((i) => i.id)).toEqual(["tarp"]);
  });

  // The same history as the bolt in supabase/tests/database/inventory_year_end_list.test.sql, so the app's average
  // and the database's agree: opening 100 at 10.00, 50 received at 24.00, 10 returned to that supplier, 40 released.
  it("comes to the same unit cost as the database", () => {
    const bolt = item("bolt", "Materials", [
      line("1", "Adjustment", "2027-12-01", "100", "1000.00"), line("2", "Receipt", "2027-12-02", "50", "1200.00"),
      { ...line("3", "Return to supplier", "2027-12-03", "-10"), linkedId: "m2" }, line("4", "Release", "2027-12-04", "-40"),
    ]);
    const [l] = yearEndList([bolt], 2027).lines;
    expect([l.quantity, new Decimal(l.unitCost!).toFixed(6), l.totalCost]).toEqual(["100", "14.000000", "1400.00"]);
  });

  it("totals each stockroom and the whole list", () => {
    expect(yearEndTotals(list.lines)).toEqual({ Office: "275.00", Materials: "1.00", all: "276.00" });
    expect(yearEndTotals([])).toEqual({ Office: "0.00", Materials: "0.00", all: "0.00" });
  });
});

describe("shownUnitCost", () => {
  it("shows 4 decimals, half-up, so quantity × unit cost reads as the total", () => {
    // 1,000 at 10.00495 is ₱10,004.95; to the centavo the unit cost would read 10.00.
    expect(shownUnitCost("10.00495")).toBe("10.0050");
    expect(shownUnitCost("14")).toBe("14.0000");
    expect(formatUnitCost("1234.56789")).toBe("₱1,234.5679");
  });
});
