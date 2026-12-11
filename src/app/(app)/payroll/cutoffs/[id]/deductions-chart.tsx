import type { deductionParts } from "@/lib/payslip";
import { formatPeso, type Money } from "@/lib/money";
import { DeductionsDonut } from "./totals-charts";

type Part = ReturnType<typeof deductionParts>[number];

// One chart colour per part, in a fixed order (globals.css, --deduct-*). The
// legend swatches match.
const COLOUR: Record<Part["key"], string> = {
  sss: "var(--deduct-sss)",
  philhealth: "var(--deduct-philhealth)",
  pagibig: "var(--deduct-pagibig)",
  withholdingTax: "var(--deduct-tax)",
  bale: "var(--deduct-bale)",
  lateUndertime: "var(--deduct-late)",
  governmentLoans: "var(--deduct-loan)",
};

// What the cutoff's deductions are made of, as a donut (deductions-and-totals
// ticket 10, a donut since interactive-totals-charts ticket 01).
export function DeductionsChart({ parts, total }: { parts: Part[]; total: Money }) {
  return (
    <DeductionsDonut
      fill
      total={formatPeso(total)}
      parts={parts.map((p) => ({
        key: p.key,
        label: p.label,
        colour: COLOUR[p.key],
        amount: formatPeso(p.amount),
        percent: `${p.percent.toFixed(1)}%`,
        share: total.isZero() ? 0 : p.amount.div(total).toNumber(),
      }))}
    />
  );
}
