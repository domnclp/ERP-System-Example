import Decimal from "decimal.js";
import { averageAt, stockValue } from "./inventory";
import { sum } from "./money";

// INV-10: the year a Year-end count is for, from today in Manila (YYYY-MM-DD).
// December counts this year; January counts the year that just ended. Other months offer none.
export function yearEndYear(today: string): number | null {
  const [year, month] = today.split("-").map(Number);
  return month === 12 ? year : month === 1 ? year - 1 : null;
}

type Stockroom = "Office" | "Materials";
type AverageRow = { movedOn: string; balance: Decimal; average: Decimal | null };

// INV-20: the Year-end list from each item's moving weighted average rows (`movingAverages`), in the order given.
// Each item with stock at Dec 31 is a line at its average then; with no average its unit cost is blank and it adds 0.
// The warnings before saving: active items at 0, and stock with no unit cost.
export function yearEndList<T extends { id: string; label: string; unit: string; stockroom: Stockroom; archived: boolean; rows: AverageRow[] }>(items: T[], year: number) {
  const lines = [];
  const atZero: T[] = [];
  const noCost: T[] = [];
  for (const i of items) {
    const { balance, average } = averageAt(i.rows, `${year}-12-31`);
    if (balance.lte(0)) {
      if (!i.archived) atZero.push(i);
      continue;
    }
    if (!average) noCost.push(i);
    lines.push({
      // toFixed, never exponent notation, so the save can check them as plain decimals.
      itemId: i.id, stockroom: i.stockroom, item: i.label, unit: i.unit, quantity: balance.toFixed(),
      unitCost: average?.toFixed() ?? null, totalCost: average ? stockValue(balance.toString(), average) : "0.00",
    });
  }
  return { lines, atZero, noCost };
}

// INV-20: the unit cost the list shows, half-up to 4 decimals, so quantity × unit cost reads as the line's total.
// The total itself comes from the unrounded average.
export const shownUnitCost = (unitCost: string) => new Decimal(unitCost).toFixed(4, Decimal.ROUND_HALF_UP);
const pesos4 = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 4, maximumFractionDigits: 4 });
export const formatUnitCost = (unitCost: string) => pesos4.format(Number(shownUnitCost(unitCost)));

// INV-20: each stockroom's total and the grand total, from the list's lines.
export function yearEndTotals(lines: { stockroom: Stockroom; totalCost: string }[]) {
  const total = (room?: Stockroom) => sum(lines.filter((l) => !room || l.stockroom === room).map((l) => l.totalCost)).toFixed(2);
  return { Office: total("Office"), Materials: total("Materials"), all: total() };
}
