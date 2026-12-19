import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

const cell = (v: string) => toCsv([[v]]);

describe("toCsv", () => {
  it("escapes a value Excel would run as a formula", () => {
    expect(cell("=SUM(1)")).toBe(`"'=SUM(1)"`);
    expect(cell("+1")).toBe(`"'+1"`);
    expect(cell("@name")).toBe(`"'@name"`);
    expect(cell("\tname")).toBe(`"'\tname"`);
    expect(cell("\rname")).toBe(`"'\rname"`);
    expect(cell("-1+2")).toBe(`"'-1+2"`);
    expect(cell("\nname")).toBe(`"'\nname"`);
  });

  it("escapes the full-width forms Excel also reads as formulas", () => {
    expect(cell("＝SUM(1)")).toBe(`"'＝SUM(1)"`);
    expect(cell("＋1")).toBe(`"'＋1"`);
    expect(cell("－1")).toBe(`"'－1"`);
    expect(cell("＠name")).toBe(`"'＠name"`);
  });

  it("leaves plain numbers and ordinary text as they are", () => {
    expect(cell("-150.00")).toBe("-150.00");
    expect(cell("150")).toBe("150");
    expect(cell("0.5")).toBe("0.5");
    expect(cell("Juan dela Cruz")).toBe("Juan dela Cruz");
  });

  it("keeps the headings of object rows", () => {
    expect(toCsv([{ Supplier: "=HYPERLINK()", Total: "-150.00" }])).toBe(`Supplier,Total\r\n"'=HYPERLINK()",-150.00`);
  });
});
