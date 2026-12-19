import { describe, expect, it } from "vitest";
import type { ContributionTable } from "./contributions";
import { deductionExample } from "./help-examples";
import type { WithholdingTable } from "./withholding";

const fixed = (value: number) => ({ kind: "fixed" as const, value });
const percent = (value: number) => ({ kind: "percent" as const, value });
const TABLES: ContributionTable[] = [
  {
    agency: "sss",
    effectiveDate: "2025-01-01",
    rows: Array.from({ length: 61 }, (_, i) => 5000 + i * 500).map((msc) => ({
      from: msc === 5000 ? 0 : msc - 250,
      to: msc === 35000 ? null : msc + 249.99,
      employee: fixed(msc * 0.05),
      employer: fixed(msc * 0.1),
      ec: msc < 15000 ? 10 : 30,
    })),
  },
  {
    agency: "philhealth",
    effectiveDate: "2024-01-01",
    rows: [
      { from: 0, to: 9999.99, employee: fixed(250), employer: fixed(250), ec: 0 },
      { from: 10000, to: 99999.99, employee: percent(2.5), employer: percent(2.5), ec: 0 },
      { from: 100000, to: null, employee: fixed(2500), employer: fixed(2500), ec: 0 },
    ],
  },
  {
    agency: "pagibig",
    effectiveDate: "2024-02-01",
    rows: [
      { from: 0, to: 1500, employee: percent(1), employer: percent(2), ec: 0 },
      { from: 1500.01, to: 10000, employee: percent(2), employer: percent(2), ec: 0 },
      { from: 10000.01, to: null, employee: fixed(200), employer: fixed(200), ec: 0 },
    ],
  },
];
const TAX: WithholdingTable[] = [{ effectiveDate: "2023-01-01", rows: [{ from: 0, fixed: 0, percent: 0 }, { from: 10417, fixed: 0, percent: 15 }] }];

describe("deductionExample", () => {
  const { first, second, working } = deductionExample("2026-11-01", TABLES, TAX, "645");

  it("takes Pag-IBIG and half of SSS on the first cutoff", () => {
    expect(first.gross.toFixed(2)).toBe("8385.00");
    expect(first.sss.toFixed(2)).toBe("212.50");
    expect(first.pagibig.toFixed(2)).toBe("200.00");
    expect(first.philhealth.toFixed(2)).toBe("0.00");
  });

  it("takes PhilHealth on the rate × 313 ÷ 12 and the rest of SSS on the month-end cutoff", () => {
    expect(second.philhealth.toFixed(2)).toBe("420.59");
    expect(second.sss.toFixed(2)).toBe("637.50");
    expect(second.pagibig.toFixed(2)).toBe("0.00");
    expect(working.sss).toContain("₱212.50");
  });

  it("taxes nothing at the minimum wage", () => {
    expect(first.minimumWageEarner).toBe(true);
    expect(first.withholdingTax.toFixed(2)).toBe("0.00");
    expect(second.withholdingTax.toFixed(2)).toBe("0.00");
  });
});
