import { describe, expect, it } from "vitest";
import { withholdingBasis, type WithholdingTable } from "./withholding";

const TABLE: WithholdingTable = {
  effectiveDate: "2023-01-01",
  rows: [
    { from: 0, fixed: 0, percent: 0 },
    { from: 10417, fixed: 0, percent: 15 },
    { from: 16667, fixed: 937.5, percent: 20 },
  ],
};
const money = (v: { toFixed: (n: number) => string }) => `₱${v.toFixed(2)}`;

describe("withholdingBasis", () => {
  it("says the pay is under the first taxed step", () => {
    expect(withholdingBasis(TABLE, 7549.39, money)).toBe("₱7549.39 taxable pay, under ₱10417.00");
  });
  it("shows the step's fixed amount and percent over its start", () => {
    expect(withholdingBasis(TABLE, 12000, money)).toBe("₱12000.00 taxable pay: 15% over ₱10417.00");
    expect(withholdingBasis(TABLE, 20000, money)).toBe("₱20000.00 taxable pay: ₱937.50 + 20% over ₱16667.00");
  });
});
