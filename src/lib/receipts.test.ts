import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { comparisonDays, counted, findsReceipt, receiptFlags, receiptTotal, totalSpent, type Receipt } from "./receipts";

const receipt = (over: Partial<Receipt> = {}): Receipt => ({
  id: "r1", date: "2026-11-26", supplier: "Sinag Packaging Trading", proofKind: "Sales invoice", proofNumber: "SI-345678",
  photo: "movements/a/b.png", receiver: "Liza Castillo",
  lines: [
    { itemId: "tarp", item: "Tarp white 6 ft", unit: "foot", quantity: "10", total: "120.00" },
    { itemId: "ink", item: "Tarpaulin ink black", unit: "liter", quantity: "3", total: null },
  ],
  returned: [], cancelled: null, locked: false, closed: false,
  ...over,
});

describe("receiptTotal", () => {
  it("adds the priced lines and skips unpriced ones", () => {
    expect(receiptTotal(receipt()).toFixed(2)).toBe("120.00");
  });
});

describe("counted and totalSpent", () => {
  const twice = receipt({ id: "r2", cancelled: { at: "2026-12-05T08:00:00Z", by: "Liza Castillo", reason: "Saved twice" } });

  it("counts every receipt but a cancelled one", () => {
    expect(counted([receipt(), twice]).map((r) => r.id)).toEqual(["r1"]);
  });

  it("adds every receipt and leaves out a cancelled one", () => {
    expect(totalSpent([receipt(), twice]).toFixed(2)).toBe("120.00");
    expect(totalSpent([twice]).toFixed(2)).toBe("0.00");
  });
});

describe("receiptFlags", () => {
  // The tarp's average just before receipt r1.
  const averages = new Map([["r1:tarp", new Decimal(10)]]);

  it("flags nothing on a clean receipt within 20% of the average", () => {
    expect(receiptFlags(receipt(), true, averages)).toEqual([]);
  });

  it("flags a line exactly 20% above as fine, and above 20% as a look", () => {
    const at = receipt({ lines: [{ itemId: "tarp", item: "Tarp", unit: "foot", quantity: "10", total: "120.00" }] });
    const over = receipt({ lines: [{ itemId: "tarp", item: "Tarp", unit: "foot", quantity: "10", total: "135.00" }] });
    expect(receiptFlags(at, true, averages)).toEqual([]);
    expect(receiptFlags(over, true, averages)).toEqual(["Tarp cost 35% above its average"]);
  });

  it("flags a missing photo and a supplier with no address", () => {
    expect(receiptFlags(receipt({ photo: null }), false, averages)).toEqual(["No proof photo", "Supplier has no address"]);
  });

  it("flags nothing on a cancelled receipt, so Needs a look leaves it out", () => {
    const cancelled = { at: "2026-12-05T08:00:00Z", by: null, reason: "Saved twice" };
    expect(receiptFlags(receipt({ photo: null, cancelled }), false, averages)).toEqual([]);
  });

  it("skips items with no average", () => {
    expect(receiptFlags(receipt(), true, new Map())).toEqual([]);
  });
});

describe("comparisonDays", () => {
  it("compares this month with the same days of last month", () => {
    expect(comparisonDays("2026-12", "2026-12-05")).toEqual({ from: "2026-11-01", to: "2026-11-05", wholeMonth: false });
  });

  it("stops at the end of a shorter month", () => {
    expect(comparisonDays("2026-03", "2026-03-31")).toEqual({ from: "2026-02-01", to: "2026-02-28", wholeMonth: true });
  });

  it("compares a past month with the whole month before, across a year", () => {
    expect(comparisonDays("2026-01", "2026-12-05")).toEqual({ from: "2025-12-01", to: "2025-12-31", wholeMonth: true });
  });
});

describe("findsReceipt", () => {
  it("finds a supplier, proof number, receiver or item in any case", () => {
    for (const q of ["sinag", "si-345", "liza", "TARPAULIN", ""]) expect(findsReceipt(receipt(), q)).toBe(true);
    expect(findsReceipt(receipt(), "bolt")).toBe(false);
  });
});
