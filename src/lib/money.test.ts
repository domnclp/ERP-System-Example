import { describe, expect, it } from "vitest";
import { changeOf, formatPeso, peso, percentsOf, pesoInWords, sum } from "./money";

describe("money", () => {
  it("avoids floating-point drift", () => {
    expect(sum(["0.1", "0.2"]).toString()).toBe("0.3");
  });

  it("rounds half-up to the centavo", () => {
    expect(peso("10.005").toString()).toBe("10.01");
    expect(peso("10.004").toString()).toBe("10");
  });

  it("formats as Philippine pesos", () => {
    expect(formatPeso("12345.6")).toBe("₱12,345.60");
  });
});

describe("percentsOf", () => {
  const add = (ps: { toNumber(): number }[]) => ps.reduce((a, p) => a + p.toNumber() * 10, 0) / 10;

  it("splits to one decimal and always adds up to 100", () => {
    expect(percentsOf(["1029696.85", "101838.15"]).map(String)).toEqual(["91", "9"]);
    const thirds = percentsOf([1, 1, 1]);
    expect(thirds.map(String)).toEqual(["33.4", "33.3", "33.3"]);
    expect(add(percentsOf(["232.07", "1250", "800.5", "0", "99999.99"]))).toBe(100);
  });

  it("gives zeros when there's nothing to split", () => {
    expect(percentsOf([0, 0]).map(String)).toEqual(["0", "0"]);
  });
});

describe("changeOf", () => {
  it("gives the change in pesos and percent of the earlier figure", () => {
    expect(changeOf("1029696.85", "1022671.73")).toMatchObject({ amount: peso("7025.12") });
    expect(changeOf("1029696.85", "1022671.73").percent?.toString()).toBe("0.7");
    expect(changeOf("900", "1000").percent?.toString()).toBe("-10");
    expect(changeOf("500", "0").percent).toBe(null);
  });

  it("spells an amount in words for a form", () => {
    expect(pesoInWords("975.375")).toBe("Nine hundred seventy-five pesos and 38 centavos");
    expect(pesoInWords("-2000")).toBe("Two thousand pesos");
    expect(pesoInWords("1")).toBe("One peso");
    expect(pesoInWords("0.01")).toBe("1 centavo");
    expect(pesoInWords("0")).toBe("Zero pesos");
    expect(pesoInWords("1012345.5")).toBe("One million twelve thousand three hundred forty-five pesos and 50 centavos");
  });
});
