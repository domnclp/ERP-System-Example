import Decimal from "decimal.js";
import { sum } from "./money";

export type Receipt = {
  id: string; date: string; supplier: string; proofKind: string; proofNumber: string; photo: string | null; receiver: string;
  lines: { itemId: string; item: string; unit: string; quantity: string; total: string | null }[];
  returned: { item: string; unit: string; quantity: string; date: string }[];
  // INV-9: who cancelled it, when and why; and whether a count since it was recorded locks it.
  cancelled: { at: string; by: string | null; reason: string } | null;
  locked: boolean;
  // INV-20: dated in a closed year.
  closed: boolean;
};

// INV-5: what a receipt cost, its priced lines added up.
export const receiptTotal = (r: Pick<Receipt, "lines">) => sum(r.lines.map((l) => l.total ?? 0));

// INV-5, INV-9: the receipts Receipts' figures count. A cancelled receipt counts for nothing.
export const counted = <T extends Pick<Receipt, "cancelled">>(rs: T[]) => rs.filter((r) => !r.cancelled);

// INV-5: what some receipts cost together, cancelled ones left out.
export const totalSpent = (rs: Pick<Receipt, "lines" | "cancelled">[]) => sum(counted(rs).map(receiptTotal));

// INV-5: a receipt line more than 20% above its item's average unit price (INV-1) just before that receipt needs a look (settled 2026-12-05).
const PRICE_WARNING = new Decimal("1.2");

// INV-5: why a receipt needs a look: no proof photo, a supplier with no address, or a line priced well above its average.
// `before` is keyed "receipt:item"; a line with no average before it isn't flagged for price. A cancelled receipt needs none (INV-9).
export function receiptFlags(r: Receipt, supplierHasAddress: boolean, before: Map<string, Decimal>) {
  if (r.cancelled) return [];
  return [
    ...(r.photo ? [] : ["No proof photo"]),
    ...(supplierHasAddress ? [] : ["Supplier has no address"]),
    ...r.lines.flatMap((l) => {
      const average = before.get(`${r.id}:${l.itemId}`);
      if (l.total == null || !average || average.isZero()) return [];
      const over = new Decimal(l.total).div(l.quantity).div(average);
      return over.gt(PRICE_WARNING) ? [`${l.item} cost ${over.minus(1).times(100).toFixed(0, Decimal.ROUND_HALF_UP)}% above its average`] : [];
    }),
  ];
}

// INV-5: the days a month's spend is compared with. A past month: the whole month before.
// This month: the same days of last month, so a month in progress doesn't look like a drop.
export function comparisonDays(month: string, today: string) {
  const start = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1));
  const from = start.toISOString().slice(0, 10);
  const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  const day = month === today.slice(0, 7) ? Math.min(Number(today.slice(8, 10)), lastDay) : lastDay;
  return { from, to: `${from.slice(0, 8)}${String(day).padStart(2, "0")}`, wholeMonth: day === lastDay };
}

// INV-5: the search finds a supplier, proof of purchase number, item or receiver, in any case.
export function findsReceipt(r: Receipt, q: string) {
  const t = q.trim().toLowerCase();
  return !t || [r.supplier, r.proofNumber, r.receiver, ...r.lines.map((l) => l.item)].some((x) => x.toLowerCase().includes(t));
}
