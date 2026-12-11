import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import { averageAt, movingAverages, type CostLine, YEAR_END_LIST, lineTotal, similarItems, stockCard, stockMark, unitChoices, stockValue, unitPrice, UNIT_PRESETS, countResult, countDifference, returnable, movementDetails, showsKind, findsMovement, waitingTotals, isLargeDrop, changeLines, changeable, rowActions, itemStatus, priceChart, needsUnitCost, monthEndValues } from "./inventory";

const saved = ["Bolt M10 x 50 mm", "M10 bolt", "Nut M10", "Tarp 4 ft white", "Box 10 x 10 x 10 in"];

describe("similarItems", () => {
  it("finds names with the same words in any order", () => {
    expect(similarItems("bolt m10", saved)).toEqual(["Bolt M10 x 50 mm", "M10 bolt"]);
  });

  it("ignores case, spaces and punctuation", () => {
    expect(similarItems("  TARP, 4ft ", saved)).toEqual([]);
    expect(similarItems("  TARP, 4 ft ", saved)).toEqual(["Tarp 4 ft white"]);
  });

  it("finds a saved name inside a longer one", () => {
    expect(similarItems("M10 bolt galvanized", saved)).toEqual(["M10 bolt"]);
  });

  it("shows nothing for a blank name", () => {
    expect(similarItems("  ", saved)).toEqual([]);
  });
});

describe("stockCard", () => {
  const line = (movedOn: string, recordedAt: string, quantity: string) => ({ movedOn, recordedAt, quantity });

  it("keeps a running balance over receipts and releases, by date then by when they were recorded", () => {
    const card = stockCard([
      line("2026-11-20", "2026-11-20T09:00:00Z", "-2.5"),
      line("2026-11-18", "2026-11-18T08:00:00Z", "10"),
      line("2026-11-20", "2026-11-20T08:00:00Z", "0.75"),
    ]);
    expect(card.map((l) => [l.quantity, l.balance])).toEqual([["10", "10"], ["0.75", "10.75"], ["-2.5", "8.25"]]);
  });

  it("adds hundredths without float drift", () => {
    expect(stockCard([line("2026-11-01", "a", "0.1"), line("2026-11-02", "b", "0.2")]).at(-1)?.balance).toBe("0.3");
  });

  it("is empty for an item with no movements", () => {
    expect(stockCard([])).toEqual([]);
  });

  // INV-8: a cancelled line stays on the card with no balance of its own and adds nothing.
  it("skips a cancelled line in the balance but still returns it", () => {
    const card = stockCard([line("2026-11-18", "a", "10"), { ...line("2026-11-19", "b", "10"), cancelled: true }, line("2026-11-20", "c", "-4")]);
    expect(card.map((l) => [l.quantity, l.balance])).toEqual([["10", "10"], ["10", null], ["-4", "6"]]);
  });
});

describe("unitPrice", () => {
  it("is the line total over the quantity, to the centavo, half-up", () => {
    expect(unitPrice("100", "3")).toBe("33.33");
    expect(unitPrice("0.05", "2")).toBe("0.03");
    expect(unitPrice("105.50", "5.25")).toBe("20.10");
  });
});

describe("unitChoices", () => {
  it("adds saved units after the presets, once each", () => {
    expect(unitChoices(["Piece", " ft ", ""])).toEqual([...UNIT_PRESETS, "ft"]);
  });
});

describe("lineTotal", () => {
  it("keeps a line total and multiplies a price for each unit, half-up to the centavo", () => {
    expect(lineTotal("105.50", "5.25", "total")).toBe("105.50");
    expect(lineTotal("12.50", "4", "each")).toBe("50.00");
    expect(lineTotal("3.35", "1.5", "each")).toBe("5.03");
  });
});

describe("movingAverages and stockValue", () => {
  // Lines a day apart, in the order given. Out kinds are typed with their minus sign, as the stock card has them.
  let day = 0;
  const line = (kind: string, quantity: string, lineTotal: string | null = null, over: Partial<CostLine> = {}): CostLine => {
    day += 1;
    return { id: `l${day}`, movementId: `m${day}`, linkedId: null, kind, movedOn: `2026-01-${String(day).padStart(2, "0")}`,
      recordedAt: `2026-01-${String(day).padStart(2, "0")}T08:00:00Z`, quantity, lineTotal, ...over };
  };
  const last = (lines: CostLine[]) => averageAt(movingAverages(lines));
  const avg = (lines: CostLine[]) => last(lines).average?.toFixed(2) ?? null;

  it("works a receipt into the stock on hand, so 10 at 5 then 90 at 6 average 5.90", () => {
    expect(avg([line("Receipt", "10", "50"), line("Receipt", "90", "540")])).toBe("5.90");
  });

  it("leaves the average on a release, write-off, count shortage, count gain and return from job", () => {
    const start = [line("Receipt", "10", "50"), line("Receipt", "10", "70")];
    for (const [kind, q] of [["Release", "-4"], ["Write-off", "-1"], ["Adjustment", "-2"], ["Adjustment", "3"], ["Return from job", "2"]]) {
      const rows = movingAverages([...start, line(kind, q)]);
      expect(rows.at(-1)!.average!.toFixed(2)).toBe("6.00");
      expect(rows.at(-1)!.balance.toString()).toBe(new Decimal(20).plus(q).toString());
    }
  });

  it("takes a return to supplier out at its receipt's unit price", () => {
    const r1 = line("Receipt", "10", "10000");
    // 22,000 − 5 × 1,000 = 17,000 over 15.
    expect(avg([r1, line("Receipt", "10", "12000"), line("Return to supplier", "-5", null, { linkedId: r1.movementId })])).toBe("1133.33");
  });

  it("prices a return from a receipt with two lines of the item at that receipt's average", () => {
    const a = line("Receipt", "4", "4000");
    const b = { ...line("Receipt", "6", "9000"), movementId: a.movementId };
    // That receipt is 1,300 each; 23,000 − 5 × 1,300 = 16,500 over 15.
    expect(avg([a, b, line("Receipt", "10", "10000"), line("Return to supplier", "-5", null, { linkedId: a.movementId })])).toBe("1100.00");
  });

  it("counts a cancelled receipt for nothing", () => {
    expect(avg([line("Receipt", "10", "50"), line("Receipt", "10", "1000", { cancelled: true }), line("Receipt", "10", "70")])).toBe("6.00");
  });

  it("works the later averages out again when an old receipt's quantity changes", () => {
    const old = line("Receipt", "10", "100");
    const later = [line("Release", "-5"), line("Receipt", "5", "100")];
    // 5 left at 10 with 5 at 20 is 15; 15 left at 10 with 5 at 20 is 12.50.
    expect(avg([old, ...later])).toBe("15.00");
    expect(avg([{ ...old, quantity: "20", lineTotal: "200" }, ...later])).toBe("12.50");
  });

  it("clears the average at 0 and starts again from the next receipt's price", () => {
    const rows = movingAverages([line("Receipt", "10", "50"), line("Release", "-10"), line("Receipt", "2", "30")]);
    expect(rows[1].average).toBeNull();
    expect(rows[2].average!.toFixed(2)).toBe("15.00");
  });

  it("has no average for stock with no priced line, and adds nothing to the value", () => {
    expect(last([line("Adjustment", "5"), line("Receipt", "3")])).toEqual({ balance: new Decimal(8), average: null });
  });

  it("gives stock with no cost the next priced receipt's price", () => {
    expect(last([line("Adjustment", "5"), line("Receipt", "3", "30")])).toEqual({ balance: new Decimal(8), average: new Decimal(10) });
  });

  it("works an opening unit cost into the average like a receipt, so 10 at 5 then 90 at 6 average 5.90", () => {
    expect(avg([line("Adjustment", "10", "50"), line("Receipt", "90", "540")])).toBe("5.90");
  });

  it("marks stock above 0 with no average as needing a unit cost", () => {
    expect(needsUnitCost("5", null)).toBe(true);
    expect(needsUnitCost("0", null)).toBe(false);
    expect(needsUnitCost("5", new Decimal(2))).toBe(false);
  });

  it("never lets a return to supplier take the average below 0", () => {
    const dear = line("Receipt", "2", "200");
    // 100 at 2.98 is 298; 2 left are 5.96; one back at 100 would leave −94.04.
    const rows = movingAverages([dear, line("Receipt", "98", "98"), line("Release", "-98"), line("Return to supplier", "-1", null, { linkedId: dear.movementId })]);
    expect(averageAt(rows)).toEqual({ balance: new Decimal(1), average: new Decimal(0) });
  });

  it("gives the average just before each line, for Needs a look", () => {
    const rows = movingAverages([line("Receipt", "10", "50"), line("Receipt", "10", "70")]);
    expect(rows[0].before).toBeNull();
    expect(rows[1].before!.toFixed(2)).toBe("5.00");
  });

  it("gives the average and balance at a date", () => {
    const rows = movingAverages([line("Receipt", "10", "50"), line("Release", "-4"), line("Receipt", "4", "60")]);
    const at = averageAt(rows, rows[1].movedOn);
    expect(at.balance.toString()).toBe("6");
    expect(at.average!.toFixed(2)).toBe("5.00");
    expect(averageAt(rows, "2025-12-31")).toEqual({ balance: new Decimal(0), average: null });
  });

  it("gives the same answers from a Year-end list line as from the whole history (INV-20)", () => {
    const at = (id: string, kind: string, movedOn: string, quantity: string, lineTotal: string | null = null, over: Partial<CostLine> = {}): CostLine =>
      ({ id, movementId: `m${id}`, linkedId: null, kind, movedOn, recordedAt: `${movedOn}T08:00:00Z`, quantity, lineTotal, ...over });
    const dear = at("1", "Receipt", "2027-03-01", "3", "10.00");
    const history = [
      dear, at("2", "Receipt", "2027-06-01", "7", "31.00"), at("3", "Release", "2027-12-31", "-2"),
      at("4", "Receipt", "2028-01-05", "4", "26.00"), at("5", "Return to supplier", "2028-02-01", "-1", null, { linkedId: dear.movementId }),
      at("6", "Release", "2028-03-01", "-3"),
    ];
    const whole = movingAverages(history);
    const dec31 = averageAt(whole, "2027-12-31");
    const start = { ...at("s", YEAR_END_LIST, "2027-12-31", dec31.balance.toString()), unitCost: dec31.average!.toString() };
    // What the loader reads: the list line, the lines after it, and the closed-year receipt the return goes back to.
    const read = movingAverages([dear, ...history.filter((l) => l.movedOn > "2027-12-31"), start]);
    const show = (rows: typeof whole) => rows.map((r) => [r.id, r.balance.toString(), r.average?.toString() ?? null]);
    expect(show(read.slice(1))).toEqual(show(whole.slice(3)));
    expect(read[0]).toMatchObject({ kind: YEAR_END_LIST, balance: dec31.balance });
    expect(averageAt(read, "2027-12-31").average!.toString()).toBe(dec31.average!.toString());
    // An item with stock at Dec 31 and nothing since keeps its list line's quantity and unit cost.
    expect(averageAt(movingAverages([start]))).toEqual({ balance: new Decimal(8), average: new Decimal("4.1") });
  });

  it("starts an item at 0 on Dec 31 from a 0 line, so a closed-year receipt read for a return isn't counted again (INV-20)", () => {
    const at = (id: string, kind: string, movedOn: string, quantity: string, lineTotal: string | null = null, over: Partial<CostLine> = {}): CostLine =>
      ({ id, movementId: `m${id}`, linkedId: null, kind, movedOn, recordedAt: `${movedOn}T08:00:00Z`, quantity, lineTotal, ...over });
    // 5 bought on Dec 10 and all used by Dec 31, so no list line. 4 more in January, then 1 back to the December receipt.
    const december = at("1", "Receipt", "2027-12-10", "5", "50.00");
    const after = [at("2", "Receipt", "2028-01-05", "4", "48.00"), at("3", "Return to supplier", "2028-01-20", "-1", null, { linkedId: december.movementId })];
    const zero = { ...at("s", YEAR_END_LIST, "2027-12-31", "0"), unitCost: null };
    const { balance, average } = averageAt(movingAverages([december, ...after, zero]));
    expect(balance.toString()).toBe("3");
    // 4 at 12.00 less 1 at 10.00 leaves 38.00 over 3.
    expect(average!.toFixed(4)).toBe("12.6667");
  });

  it("keeps the average exact and rounds the stock value half-up to the centavo", () => {
    const rows = movingAverages([line("Receipt", "3", "10")]);
    // Exact 3.333…, not 3.33: 3 × 10 ÷ 3 = 10.00. 0.005 rounds up.
    expect(stockValue("3", rows[0].average!)).toBe("10.00");
    expect(stockValue("1", new Decimal("0.005"))).toBe("0.01");
  });
});

describe("priceChart", () => {
  const line = (id: string, movedOn: string, kind: string, quantity: string, lineTotal: string | null = null, over = {}) =>
    ({ id, movementId: `m${id}`, linkedId: null, kind, movedOn, recordedAt: `${movedOn}T08:00:00Z`, quantity, lineTotal, supplier: "Example Supplier", ...over });

  it("shows nothing without a priced receipt", () => {
    expect(priceChart([line("1", "2026-05-01", "Receipt", "5")], "2026-12-06")).toBeNull();
    expect(priceChart([line("1", "2026-05-01", "Receipt", "5", "50", { cancelled: true })], "2026-12-06")).toBeNull();
    expect(priceChart([line("1", "2025-01-10", "Receipt", "5", "50"), line("2", "2025-02-10", "Release", "-5")], "2026-12-06")).toBeNull();
  });

  it("steps at each change in the last 12 months, starting from the average before them, with a dot per receipt", () => {
    const chart = priceChart([
      line("1", "2025-11-30", "Receipt", "10", "50"),
      line("2", "2026-02-01", "Release", "-4"),
      line("3", "2026-03-01", "Receipt", "6", "54", { supplier: "Bolt" }),
      line("4", "2026-03-01", "Receipt", "2", "30", { cancelled: true }),
      line("5", "2026-04-01", "Release", "-12"),
      line("6", "2026-06-01", "Receipt", "4", "48"),
    ], "2026-12-06")!;
    expect(chart.from).toBe("2025-12-06");
    expect(chart.steps).toEqual([
      { on: "2025-12-06", average: "5.00" },
      { on: "2026-03-01", average: "7.00" },
      { on: "2026-04-01", average: null },
      { on: "2026-06-01", average: "12.00" },
    ]);
    expect(chart.dots).toEqual([
      { id: "3", on: "2026-03-01", supplier: "Bolt", price: "9.00" },
      { id: "6", on: "2026-06-01", supplier: "Example Supplier", price: "12.00" },
    ]);
    expect([chart.first, chart.latest, chart.highest, chart.lowest]).toEqual(["5.00", "12.00", "12.00", "9.00"]);
  });

  it("keeps a flat line with no dots when every receipt is older than 12 months", () => {
    const chart = priceChart([line("1", "2025-01-10", "Receipt", "10", "50")], "2026-12-06")!;
    expect(chart.steps).toEqual([{ on: "2025-12-06", average: "5.00" }]);
    expect(chart.dots).toEqual([]);
    expect([chart.highest, chart.lowest]).toEqual([null, null]);
  });
});

describe("monthEndValues", () => {
  const line = (id: string, kind: string, movedOn: string, quantity: string, lineTotal: string | null = null, over: Partial<CostLine> = {}): CostLine =>
    ({ id, movementId: `m${id}`, linkedId: null, kind, movedOn, recordedAt: `${movedOn}T08:00:00Z`, quantity, lineTotal, ...over });
  const bond = movingAverages([
    line("1", "Receipt", "2026-09-10", "10", "100"),
    line("2", "Release", "2026-10-05", "-4"),
    line("3", "Receipt", "2026-11-20", "6", "90"),
    line("4", "Receipt", "2026-11-25", "100", "1000", { cancelled: true }),
  ]);
  const tarp = movingAverages([line("5", "Receipt", "2026-10-31", "3", "10")]);
  const items = [{ stockroom: "Office" as const, rows: bond }, { stockroom: "Materials" as const, rows: tarp }];

  it("values each stockroom at each month's end, from the first movement's month, today for this month", () => {
    // Oct: 6 bond at 10 = 60; 3 tarp at 3.333… = 10. Nov: 6 at 10 + 6 at 15 = 12 at 12.50 = 150.
    expect(monthEndValues(items, "2026-12-06")).toEqual([
      { month: "2026-09", end: "2026-09-30", office: "100.00", materials: "0.00" },
      { month: "2026-10", end: "2026-10-31", office: "60.00", materials: "10.00" },
      { month: "2026-11", end: "2026-11-30", office: "150.00", materials: "10.00" },
      { month: "2026-12", end: "2026-12-06", office: "150.00", materials: "10.00" },
    ]);
  });

  it("rounds each item half-up to the centavo before adding", () => {
    const third = movingAverages([line("6", "Receipt", "2026-12-01", "3", "10"), line("7", "Release", "2026-12-02", "-2")]);
    expect(monthEndValues([{ stockroom: "Materials", rows: third }], "2026-12-06").at(-1)!.materials).toBe("3.33");
  });

  it("keeps only the last 12 months", () => {
    const old = movingAverages([line("8", "Receipt", "2024-05-01", "1", "5")]);
    const months = monthEndValues([{ stockroom: "Office", rows: old }], "2026-12-06");
    expect(months.map((m) => m.month)).toEqual(["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(months[0]!.office).toBe("5.00");
  });

  it("shows nothing before the first movement", () => {
    expect(monthEndValues([], "2026-12-06")).toEqual([]);
  });
});

describe("itemStatus", () => {
  it("gives an item its stock mark, or In stock", () => {
    expect(itemStatus({ balance: "0", reorderLevel: null })).toBe("Out of stock");
    expect(itemStatus({ balance: "3", reorderLevel: "5" })).toBe("Low stock");
    expect(itemStatus({ balance: "9", reorderLevel: "5" })).toBe("In stock");
  });
});

describe("stockMark", () => {
  it("marks an item at 0 out of stock, with or without a reorder level", () => {
    expect(stockMark("0", null)).toBe("Out of stock");
    expect(stockMark("0", "5")).toBe("Out of stock");
    expect(stockMark("0", "0")).toBe("Out of stock");
  });

  it("marks an item at or below its reorder level low", () => {
    expect(stockMark("5", "5")).toBe("Low stock");
    expect(stockMark("2.5", "2.51")).toBe("Low stock");
  });

  it("marks nothing above the level or with no level", () => {
    expect(stockMark("5.01", "5")).toBeNull();
    expect(stockMark("1", null)).toBeNull();
  });
});

describe("countResult", () => {
  const applied = (counted: string, balance: string) => countResult({ state: "applied", counted, balance }, "foot");

  it("matches when the count is the available stock", () => {
    expect(applied("12", "12.00")).toBe("Matches");
    expect(applied("0", "0")).toBe("Matches");
  });

  it("shows a small difference as an adjustment, plus or minus, in the item's unit", () => {
    expect(applied("98", "100")).toBe("Adjusted −2 foot");
    expect(applied("103", "100")).toBe("Adjusted +3 foot");
  });

  it("keeps decimals without float drift", () => {
    expect(applied("100.3", "100.1")).toBe("Adjusted +0.2 foot");
    expect(applied("1999.75", "2000")).toBe("Adjusted −0.25 foot");
  });

  it("says a bigger difference is waiting", () => {
    expect(countResult({ state: "waiting", counted: "50", balance: "100" }, "foot")).toBe("Waiting for approval");
  });
});

describe("countDifference", () => {
  it("signs the counted quantity minus the available stock, in the item's unit", () => {
    expect(countDifference("80", "100.00", "piece")).toBe("−20 piece");
    expect(countDifference("5", "0", "roll")).toBe("+5 roll");
    expect(countDifference("1250", "1.5", "foot")).toBe("+1,248.5 foot");
  });
});

describe("returnable", () => {
  const left = (lines: { itemId: string; quantity: string }[], back: { itemId: string; quantity: string }[]) =>
    returnable(lines, back).map((l) => [l.itemId, l.quantity, l.left]);

  it("leaves everything to return when nothing came back", () => {
    expect(left([{ itemId: "bolt", quantity: "10" }], [])).toEqual([["bolt", "10", "10"]]);
  });

  it("takes off what came back", () => {
    expect(left([{ itemId: "bolt", quantity: "10" }], [{ itemId: "bolt", quantity: "3" }, { itemId: "bolt", quantity: "0.25" }]))
      .toEqual([["bolt", "10", "6.75"]]);
  });

  it("leaves 0 when everything came back, never below", () => {
    expect(left([{ itemId: "pen", quantity: "2" }], [{ itemId: "pen", quantity: "2" }])).toEqual([["pen", "2", "0"]]);
    expect(left([{ itemId: "pen", quantity: "2" }], [{ itemId: "pen", quantity: "3" }])).toEqual([["pen", "2", "0"]]);
  });

  it("adds up two lines of one item", () => {
    expect(left([{ itemId: "tarp", quantity: "4.5" }, { itemId: "tarp", quantity: "0.5" }], [{ itemId: "tarp", quantity: "1" }]))
      .toEqual([["tarp", "5", "4"]]);
  });

  it("ignores returns of another item", () => {
    expect(left([{ itemId: "bolt", quantity: "10" }], [{ itemId: "nut", quantity: "4" }])).toEqual([["bolt", "10", "10"]]);
  });
});

describe("movementDetails", () => {
  const line = { supplier: "Ace Hardware", proofKind: "Official receipt", proofNumber: "1234", jobOrder: null, reason: null };
  it("names a receipt's supplier and proof, and a return to supplier's with its reason", () => {
    expect(movementDetails({ ...line, kind: "Receipt" })).toBe("Ace Hardware · Official receipt 1234");
    expect(movementDetails({ ...line, kind: "Return to supplier", reason: "Wrong size" })).toBe("Ace Hardware · Official receipt 1234 · Wrong size");
  });
  it("names a release's job order, or office use", () => {
    expect(movementDetails({ ...line, kind: "Release", jobOrder: "JO-123" })).toBe("Job order JO-123");
    expect(movementDetails({ ...line, kind: "Return from job" })).toBe("Office use");
  });
  it("shows a write-off's or an adjustment's reason", () => {
    expect(movementDetails({ ...line, kind: "Write-off", reason: "Cracked" })).toBe("Cracked");
    expect(movementDetails({ ...line, kind: "Adjustment", reason: "Count difference" })).toBe("Count difference");
  });
});

describe("showsKind", () => {
  it("groups the kinds as the stock card's filters, with adjustments on their own", () => {
    const kinds = ["Receipt", "Release", "Return to supplier", "Return from job", "Write-off", "Adjustment"];
    expect(kinds.filter((k) => showsKind("all", k))).toEqual(kinds);
    expect(kinds.filter((k) => showsKind("received", k))).toEqual(["Receipt"]);
    expect(kinds.filter((k) => showsKind("released", k))).toEqual(["Release"]);
    expect(kinds.filter((k) => showsKind("returned", k))).toEqual(["Return to supplier", "Return from job", "Write-off"]);
    expect(kinds.filter((k) => showsKind("adjusted", k))).toEqual(["Adjustment"]);
  });
});

describe("findsMovement", () => {
  const line = { item: "Bolt M10", supplier: "Ace Hardware", jobOrder: "JO-123", proofNumber: "SI-9", employee: "Juan Cruz" };
  it("finds the item, supplier, job order, proof number or employee in any case", () => {
    for (const q of ["bolt m10", "ACE", "jo-123", "si-9", "  m10  ", "juan", ""]) expect(findsMovement(line, q)).toBe(true);
  });
  it("skips a line that holds none of it", () => {
    expect(findsMovement({ ...line, supplier: null, jobOrder: null, proofNumber: null, employee: null }, "ace")).toBe(false);
  });
});

describe("waitingTotals", () => {
  it("counts and values the short and over counts at the average unit price", () => {
    const averages = new Map([["a", new Decimal("2.505")], ["b", new Decimal("10")]]);
    const totals = waitingTotals([
      { itemId: "a", counted: "80", balance: "100" },
      { itemId: "b", counted: "46", balance: "40" },
      { itemId: "c", counted: "1", balance: "9" },
    ], averages);
    expect(totals.short.count).toBe(2);
    expect(totals.short.value.toFixed(2)).toBe("50.10");
    expect(totals.over.count).toBe(1);
    expect(totals.over.value.toFixed(2)).toBe("60.00");
  });
});

describe("isLargeDrop", () => {
  it("marks a count below half the available stock", () => {
    expect(isLargeDrop("5", "84")).toBe(true);
    expect(isLargeDrop("42", "84")).toBe(false);
    expect(isLargeDrop("351", "305")).toBe(false);
  });
});

describe("changeLines", () => {
  it("turns a receipt's change into field, old and new lines, in form order", () => {
    expect(changeLines({
      kind: "Receipt",
      old: { proof_number: "SI-1", moved_on: "2026-12-01", employee_id: "Ana Cruz", supplier_id: "Sinag Trading" },
      new: { proof_number: "SI-11", moved_on: "2026-12-02", employee_id: "Ben Reyes", supplier_id: "Lito Hardware" },
    })).toEqual([
      { field: "Date", old: "Dec 1, 2026", new: "Dec 2, 2026" },
      { field: "Supplier", old: "Sinag Trading", new: "Lito Hardware" },
      { field: "Proof number", old: "SI-1", new: "SI-11" },
      { field: "Received by", old: "Ana Cruz", new: "Ben Reyes" },
    ]);
  });

  it("shows a line's quantity and line total as numbers and pesos", () => {
    expect(changeLines({ kind: "Receipt", old: { quantity: 1200, line_total: 1000 }, new: { quantity: 1250.5, line_total: 1500.25 } })).toEqual([
      { field: "Quantity", old: "1,200", new: "1,250.5" },
      { field: "Line total", old: "₱1,000.00", new: "₱1,500.25" },
    ]);
  });

  it("joins our rider and an outside delivery into one Delivered by line", () => {
    expect(changeLines({
      kind: "Receipt", old: { delivered_by: null, delivered_by_name: "Lalamove" }, new: { delivered_by: "Ana Cruz", delivered_by_name: null },
    })).toEqual([{ field: "Delivered by", old: "Lalamove", new: "Ana Cruz" }]);
  });

  it("marks a photo as a file and shows an empty value as a dash", () => {
    expect(changeLines({ kind: "Release", old: { photo_path: null, employee_id: "Ana Cruz" }, new: { photo_path: "movements/a/b.jpg", employee_id: "Ben Reyes" } }))
      .toEqual([
        { field: "Taken by", old: "Ana Cruz", new: "Ben Reyes" },
        { field: "Signed slip", old: "—", new: "movements/a/b.jpg", file: true },
      ]);
  });

  it("shows a line's item change by the saved item names", () => {
    expect(changeLines({ kind: "Receipt", old: { item_id: "a", item: "Tarp whte 6 ft" }, new: { item_id: "b", item: "Tarp white 6 ft" } }))
      .toEqual([{ field: "Item", old: "Tarp whte 6 ft", new: "Tarp white 6 ft" }]);
  });

  it("shows a removed line's item, quantity and price", () => {
    expect(changeLines({ kind: "Receipt", old: { removed: { item: "Tarp whte 6 ft", quantity: 10, unit: "piece", line_total: 500 } }, new: { removed: null } }))
      .toEqual([{ field: "Removed line", old: "Tarp whte 6 ft, 10 piece, ₱500.00", new: "—" }]);
    expect(changeLines({ kind: "Release", old: { removed: { item: "Rope", quantity: 1.5, unit: "m", line_total: null } }, new: { removed: null } }))
      .toEqual([{ field: "Removed line", old: "Rope, 1.5 m", new: "—" }]);
  });
});

describe("rowActions", () => {
  const row = { kind: "Receipt", cancelled: false, locked: false, returned: false, left: "5", closed: false };

  it("offers Change, Cancel and Return on a receipt with stock left to return", () => {
    expect(rowActions(row)).toEqual({ change: true, cancel: true, return: true });
  });

  it("offers nothing on a cancelled row", () => {
    expect(rowActions({ ...row, cancelled: true })).toEqual({ change: false, cancel: false, return: false });
  });

  it("offers no Cancel under the count lock or while a return is linked", () => {
    expect(rowActions({ ...row, locked: true }).cancel).toBe(false);
    expect(rowActions({ ...row, returned: true }).cancel).toBe(false);
  });

  it("offers Cancel on releases, returns and write-offs, never on a count's adjustment", () => {
    const kinds = ["Release", "Return to supplier", "Return from job", "Write-off", "Adjustment"];
    expect(kinds.filter((kind) => rowActions({ ...row, kind, left: "0" }).cancel)).toEqual(kinds.slice(0, 4));
  });

  it("offers no Change or Cancel in a closed year, and still offers Return (INV-20)", () => {
    expect(rowActions({ ...row, closed: true })).toEqual({ change: false, cancel: false, return: true });
  });

  it("offers Return only on a receipt or release with stock left", () => {
    expect(rowActions({ ...row, left: "0" }).return).toBe(false);
    expect(rowActions({ ...row, kind: "Write-off" }).return).toBe(false);
  });
});

describe("changeable", () => {
  it("offers Change on every row but a count's adjustment", () => {
    expect(["Receipt", "Release", "Return to supplier", "Return from job", "Write-off", "Adjustment"].filter(changeable))
      .toEqual(["Receipt", "Release", "Return to supplier", "Return from job", "Write-off"]);
  });
});
