import { describe, expect, it } from "vitest";
import { peso } from "./money";
import { annexF, notQualifiedReason } from "./substituted-filing";

const row = (last: string, more: Partial<Parameters<typeof annexF>[0][number]> = {}) => ({
  employee: { last_name: last, first_name: "Ana", middle_name: null, tin: "123-456-789-000" },
  previousEmployer: false,
  taxDue: peso("12500.00"),
  withheld: peso("12500.00"),
  gross: peso("300000.00"),
  adjustments: peso("1500.50"),
  thirteenth: peso("25000.00"),
  ...more,
});

describe("notQualifiedReason", () => {
  it("qualifies one employer, an adjusted year and tax due equal to tax withheld", () => {
    expect(notQualifiedReason(row("Cruz"))).toBeNull();
  });

  it("fails on a previous employer, even with ₱0 figures", () => {
    expect(notQualifiedReason(row("Cruz", { previousEmployer: true }))).toBe("had a previous employer this year");
  });

  it("fails before the year-end tax adjustment", () => {
    expect(notQualifiedReason(row("Cruz", { taxDue: null }))).toBe("no year-end tax adjustment yet");
  });

  it("fails when tax due and tax withheld differ by a centavo", () => {
    expect(notQualifiedReason(row("Cruz", { withheld: peso("12499.99") }))).toBe("tax due ₱12,500.00 isn't the ₱12,499.99 withheld");
  });

  it("qualifies a leaver on their final cutoff's adjustment, with no December", () => {
    // Left in June: the final cutoff squared the year's tax (PAY-23, PAY-26).
    expect(notQualifiedReason(row("Reyes", { taxDue: peso("3200.40"), withheld: peso("3200.40") }))).toBeNull();
  });

  it("qualifies a minimum wage earner with nothing due and nothing withheld", () => {
    expect(notQualifiedReason(row("Santos", { taxDue: peso("0"), withheld: peso("0") }))).toBeNull();
  });
});

describe("annexF", () => {
  it("lists the qualified with compensation and totals, and the rest with their reason", () => {
    const list = annexF([
      row("Cruz"),
      row("Reyes", { taxDue: peso("3200.40"), withheld: peso("3200.40"), gross: peso("90000.00"), adjustments: peso("0"), thirteenth: peso("7500.00"), employee: { last_name: "Reyes", first_name: "Ben", middle_name: "Lim", tin: null } }),
      row("Santos", { previousEmployer: true }),
    ]);
    expect(list.qualified.map((r) => [r.employee.last_name, r.compensation.toFixed(2), r.taxDue.toFixed(2), r.withheld.toFixed(2)])).toEqual([
      ["Cruz", "326500.50", "12500.00", "12500.00"],
      ["Reyes", "97500.00", "3200.40", "3200.40"],
    ]);
    expect(Object.values(list.totals).map((t) => t.toFixed(2))).toEqual(["424000.50", "15700.40", "15700.40"]);
    expect(list.notQualified.map((n) => [n.row.employee.last_name, n.reason])).toEqual([["Santos", "had a previous employer this year"]]);
    expect(list.missingTins).toBe(1);
  });

  it("totals ₱0 when nobody qualifies", () => {
    const list = annexF([row("Cruz", { taxDue: null })]);
    expect(list.qualified).toEqual([]);
    expect(list.totals.withheld.toFixed(2)).toBe("0.00");
  });
});
