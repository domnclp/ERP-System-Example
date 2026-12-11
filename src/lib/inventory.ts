// Pure inventory rules. No database access.
import Decimal from "decimal.js";
import { formatDate, pickMonth, shiftMonth } from "./dates";
import { formatPeso, peso, sum } from "./money";

const words = (name: string) => new Set(name.toLowerCase().match(/[a-z0-9]+/g) ?? []);
const within = (a: Set<string>, b: Set<string>) => [...a].every((w) => b.has(w));

// INV-4: an item's name with its size, as one label: "Bond paper A4".
export const itemLabel = (i: { name: string; size: string | null }) => (i.size ? `${i.name} ${i.size}` : i.name);

// INV-4: saved names with the same words in any order, or whose words all sit
// in the other, so "M10 bolt" shows before "Bolt M10" is added.
export function similarItems(name: string, saved: string[]): string[] {
  const typed = words(name);
  if (!typed.size) return [];
  return saved.filter((s) => {
    const other = words(s);
    return other.size > 0 && (within(typed, other) || within(other, typed));
  });
}

// INV-8: lines by date, then by when they were recorded, each with the balance after it.
// A cancelled line adds nothing and has no balance of its own.
export function stockCard<T extends { movedOn: string; recordedAt: string; quantity: string; cancelled?: boolean }>(lines: T[]): (T & { balance: string | null })[] {
  let balance = new Decimal(0);
  return lines
    .toSorted((a, b) => a.movedOn.localeCompare(b.movedOn) || a.recordedAt.localeCompare(b.recordedAt))
    .map((l) => ({ ...l, balance: l.cancelled ? null : (balance = balance.plus(l.quantity)).toString() }));
}

// INV-7, INV-8: what a movement line is, as the stock card and Movements show it, after its kind.
// A return names its receipt's supplier and proof or its release's job order.
export function movementDetails(l: {
  kind: string; supplier: string | null; proofKind: string | null; proofNumber: string | null; jobOrder: string | null; reason: string | null;
}) {
  const proof = `${l.supplier} · ${l.proofKind} ${l.proofNumber}`;
  const job = l.jobOrder ? `Job order ${l.jobOrder}` : "Office use";
  const reason = l.reason ? [l.reason] : [];
  switch (l.kind) {
    case "Receipt": return proof;
    case "Release": return job;
    case "Return to supplier": return [proof, ...reason].join(" · ");
    case "Return from job": return [job, ...reason].join(" · ");
    default: return l.reason ?? (l.kind === "Write-off" ? "" : l.kind);
  }
}

// INV-8: the stock card's and Movements' filters. Adjustments have their own on Movements only.
export type MovementShow = "all" | "received" | "released" | "returned" | "adjusted";
const SHOWN: Record<MovementShow, string[] | null> = {
  all: null, received: ["Receipt"], released: ["Release"], returned: ["Return to supplier", "Return from job", "Write-off"], adjusted: ["Adjustment"],
};
export const showsKind = (show: MovementShow, kind: string) => SHOWN[show]?.includes(kind) ?? true;

// Movements' search: the item, supplier, job order, proof number or the employee under Recorded by, in any case.
export function findsMovement(l: { item: string; supplier: string | null; jobOrder: string | null; proofNumber: string | null; employee: string | null }, q: string) {
  const query = q.trim().toLowerCase();
  return [l.item, l.supplier, l.jobOrder, l.proofNumber, l.employee].some((v) => v?.toLowerCase().includes(query));
}

// INV-4: units offered when adding an item, joined with the units already saved.
export const UNIT_PRESETS = [
  "piece", "set", "pair", "dozen", "box", "pack", "bundle", "bag", "sack", "case", "carton", "roll", "ream", "pad", "sheet",
  "bottle", "can", "tube", "cartridge", "gallon", "liter", "milliliter", "kilogram", "gram", "meter", "centimeter", "foot",
  "inch", "yard", "square meter", "square foot", "board foot", "length",
];
export const unitChoices = (saved: string[]) =>
  [...new Set([...UNIT_PRESETS, ...saved.map((u) => u.trim().toLowerCase()).filter(Boolean)])];

// INV-5: worked out on read, never stored.
export const unitPrice = (lineTotal: string, quantity: string) => peso(new Decimal(lineTotal).div(quantity)).toFixed(2);

// INV-1, INV-8: one item's movement line. Out kinds carry their minus sign, as on the stock card.
export type CostLine = {
  id: string; movementId: string; linkedId: string | null; kind: string; movedOn: string; recordedAt: string;
  quantity: string; lineTotal: string | null; cancelled?: boolean;
  // INV-20: only on a Year-end list line, the item's starting point.
  unitCost?: string | null;
};

// INV-20: the kind of the line a loader adds for the item's line on the latest saved Year-end list.
export const YEAR_END_LIST = "Year-end list";

// INV-1: the database has these rules too (`inventory_average_at`, for the Year-end list); change both together.
// INV-1: one item's lines in order (moved on, recorded at, line), each with the balance and the moving weighted
// average after it, and the average just before it (INV-5). A priced receipt, or an opening balance with a unit cost (INV-12),
// works the average out again from the stock on hand. A return to supplier goes out at its receipt's unit price for the item (INV-7). Every other line, an unpriced
// receipt and a cancelled line move the balance only, or nothing. At 0 there's no average until the next priced receipt.
// The average isn't rounded. Only an opening balance's adjustment line can have a line total (the database's guard).
// INV-20: a Year-end list line starts the item at its quantity and unit cost on that Dec 31 and comes first. Lines on
// or before it only price a later return to supplier.
export function movingAverages<T extends CostLine>(lines: T[]) {
  const start = lines.find((l) => l.kind === YEAR_END_LIST);
  const live = lines.filter((l) => !l.cancelled);
  const priced = (l: CostLine) => (l.kind === "Receipt" || l.kind === "Adjustment") && l.lineTotal !== null;
  const receipts = new Map<string, { spent: Decimal; quantity: Decimal }>();
  for (const l of live.filter(priced)) {
    const r = receipts.get(l.movementId) ?? { spent: new Decimal(0), quantity: new Decimal(0) };
    receipts.set(l.movementId, { spent: r.spent.plus(l.lineTotal!), quantity: r.quantity.plus(l.quantity) });
  }
  let balance = new Decimal(start?.quantity ?? 0);
  let average: Decimal | null = start?.unitCost == null ? null : new Decimal(start.unitCost);
  const first = start ? [{ ...start, balance, average, before: null }] : [];
  return [...first, ...lines
    .filter((l) => !start || l.movedOn > start.movedOn)
    .toSorted((a, b) => a.movedOn.localeCompare(b.movedOn) || a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id))
    .map((l) => {
      const before = average;
      if (!l.cancelled) {
        const next = balance.plus(l.quantity);
        const bought = priced(l) ? receipts.get(l.movementId) : undefined;
        const back = l.kind === "Return to supplier" && l.linkedId ? receipts.get(l.linkedId) : undefined;
        // Stock with no cost on hand takes the receipt's price, so no made-up price shows.
        if (bought) average = average ? average.times(balance).plus(l.lineTotal!).div(next) : new Decimal(l.lineTotal!).div(l.quantity);
        // Never below 0, for when what's left cost less than the receipt it goes back to.
        else if (back && average && next.gt(0)) average = Decimal.max(0, average.times(balance).plus(back.spent.div(back.quantity).times(l.quantity)).div(next));
        balance = next;
        if (balance.lte(0)) average = null;
      }
      return { ...l, balance, average, before };
    })];
}

// INV-1: the balance and average after the last line on or before a date, or after every line.
export function averageAt(rows: { movedOn: string; balance: Decimal; average: Decimal | null }[], date?: string) {
  const row = rows.findLast((r) => !date || r.movedOn <= date);
  return { balance: row?.balance ?? new Decimal(0), average: row?.average ?? null };
}

// INV-12: stock with no average has no value, so its item is marked until an opening unit cost or a receipt price is typed.
export const needsUnitCost = (balance: string, average: Decimal | string | null) => !average && new Decimal(balance).gt(0);

// INV-8: the item page's Average unit price chart over the 12 months to today (Manila). The average after each line
// on a date gives a step, from the average before the window; a step with no average (stock at 0) breaks the line.
// Each priced receipt in the window is a dot. Null when the item has no priced receipt, or nothing to draw.
export function priceChart<T extends CostLine & { supplier: string | null }>(lines: T[], today: string) {
  const priced = (l: T) => l.kind === "Receipt" && l.lineTotal !== null && !l.cancelled;
  if (!lines.some(priced)) return null;
  // The same day a year before; Feb 29 becomes Mar 1.
  const from = new Date(Date.UTC(Number(today.slice(0, 4)) - 1, Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)))).toISOString().slice(0, 10);
  const rows = movingAverages(lines);
  const shown = (a: Decimal | null) => (a ? peso(a).toFixed(2) : null);
  const steps = [{ on: from, average: shown(rows.findLast((r) => r.movedOn < from)?.average ?? null) }];
  for (const r of rows.filter((r) => r.movedOn >= from && !r.cancelled)) {
    if (steps.at(-1)!.on === r.movedOn) steps.pop();
    if (steps.at(-1)?.average !== shown(r.average)) steps.push({ on: r.movedOn, average: shown(r.average) });
  }
  const dots = rows.filter((r) => r.movedOn >= from && priced(r))
    .map((r) => ({ id: r.id, on: r.movedOn, supplier: r.supplier, price: unitPrice(r.lineTotal!, r.quantity) }));
  const prices = dots.map((d) => new Decimal(d.price));
  const averages = steps.flatMap((s) => (s.average ? [s.average] : []));
  // Nothing to draw: every receipt is older and the stock ran out before the 12 months.
  if (!dots.length && !averages.length) return null;
  return {
    from, to: today, steps, dots,
    first: averages[0] ?? null, latest: steps.at(-1)!.average,
    highest: prices.length ? Decimal.max(...prices).toFixed(2) : null,
    lowest: prices.length ? Decimal.min(...prices).toFixed(2) : null,
  };
}

// INV-1: each stockroom's stock value at each month's end (this month: today), over the last 12 months,
// from the month of the first movement. Each item is its balance × average, half-up to the centavo, as on the item table.
export function monthEndValues(
  items: { stockroom: "Office" | "Materials"; rows: { movedOn: string; balance: Decimal; average: Decimal | null; cancelled?: boolean }[] }[],
  today: string,
) {
  const first = items.flatMap((i) => i.rows.filter((r) => !r.cancelled).map((r) => r.movedOn.slice(0, 7))).sort()[0];
  if (!first) return [];
  const value = (stockroom: string, end: string) => sum(items.filter((i) => i.stockroom === stockroom).map((i) => {
    const { balance, average } = averageAt(i.rows, end);
    return average ? stockValue(balance.toFixed(), average) : "0";
  })).toFixed(2);
  return Array.from({ length: 12 }, (_, i) => shiftMonth(today.slice(0, 7), i - 11))
    .filter((month) => month >= first)
    .map((month) => {
      const end = month === today.slice(0, 7) ? today : pickMonth(month, today).to;
      return { month, end, office: value("Office", end), materials: value("Materials", end) };
    });
}

// INV-7: each item on a receipt or release, its lines of the same item added up,
// with what is left to return after the returns linked to it. Never below 0.
export function returnable<T extends { itemId: string; quantity: string }>(lines: T[], back: { itemId: string; quantity: string }[]) {
  const items = new Map<string, T>();
  for (const l of lines) {
    const seen = items.get(l.itemId);
    items.set(l.itemId, { ...(seen ?? l), quantity: new Decimal(seen?.quantity ?? 0).plus(l.quantity).toString() });
  }
  return [...items.values()].map((l) => {
    const returned = back.filter((b) => b.itemId === l.itemId).reduce((s, b) => s.plus(b.quantity), new Decimal(0));
    return { ...l, left: Decimal.max(0, new Decimal(l.quantity).minus(returned)).toString() };
  });
}

// INV-1: balance × average unit price, half-up to the centavo.
export const stockValue = (balance: string, average: Decimal) => peso(average.times(balance)).toFixed(2);

// INV-5: the price is typed for the whole line or for each unit; a price for each unit is multiplied out, half-up to the centavo.
export const lineTotal = (price: string, quantity: string, priceIs: "total" | "each") =>
  priceIs === "each" ? peso(new Decimal(price).times(quantity)).toFixed(2) : peso(price).toFixed(2);

// INV-14: an item at 0 is out of stock, with or without a reorder level; at or below a set level it's low.
export function stockMark(balance: string, reorderLevel: string | null) {
  const stock = new Decimal(balance);
  if (stock.lte(0)) return "Out of stock";
  return reorderLevel !== null && stock.lte(reorderLevel) ? "Low stock" : null;
}

// INV-1, INV-14: the item list's Status. Archived items aren't on the list (INV-4).
export const itemStatus = (i: { balance: string; reorderLevel: string | null }) =>
  stockMark(i.balance, i.reorderLevel) ?? "In stock";

// INV-10, INV-11: what a counted row shows, from the saved count and the available stock recorded with it.
export function countResult(count: { state: "applied" | "waiting" | "refused"; counted: string; balance: string }, unit: string) {
  if (count.state === "waiting") return "Waiting for approval";
  if (count.state === "refused") return "Refused";
  return new Decimal(count.counted).eq(count.balance) ? "Matches" : `Adjusted ${countDifference(count.counted, count.balance, unit)}`;
}

// INV-11: the counted quantity minus the available stock recorded with it, signed, like "−2 piece".
export function countDifference(counted: string, balance: string, unit: string) {
  const difference = new Decimal(counted).minus(balance);
  const amount = difference.abs().toNumber().toLocaleString("en-US", { maximumFractionDigits: 2 });
  return `${difference.isNegative() ? "−" : "+"}${amount} ${unit}`;
}

// INV-11: the waiting counts split into short and over, each valued at the average unit price, half-up to the centavo.
// A count of an item with no priced receipt adds to the number only.
export function waitingTotals(counts: { itemId: string; counted: string; balance: string }[], averages: Map<string, Decimal>) {
  const side = (short: boolean) => {
    const these = counts.filter((c) => (short ? new Decimal(c.counted).lt(c.balance) : new Decimal(c.counted).gt(c.balance)));
    const value = these.reduce((acc, c) => {
      const average = averages.get(c.itemId);
      return average ? acc.plus(peso(average.times(new Decimal(c.counted).minus(c.balance).abs()))) : acc;
    }, new Decimal(0));
    return { count: these.length, value };
  };
  return { short: side(true), over: side(false) };
}

// INV-11: a count below half the available stock is marked "Large drop" on Waiting counts.
export const isLargeDrop = (counted: string, balance: string) => new Decimal(counted).lt(new Decimal(balance).div(2));

// INV-9: the stock card rows that offer Change: every kind but a count's adjustment.
export const changeable = (kind: string) => kind !== "Adjustment";

// INV-7, INV-9: what a stock card row offers, before permissions. A cancelled row offers nothing. Cancel needs no
// count lock and no return linked that isn't cancelled; a count's adjustment is never cancelled. Return needs stock left.
// INV-20: a row in a closed year offers no Change or Cancel; a return to it is dated in the new year.
export function rowActions(l: { kind: string; cancelled: boolean; locked: boolean; returned: boolean; left: string; closed: boolean }) {
  const live = !l.cancelled && !l.closed;
  return {
    change: live && changeable(l.kind),
    cancel: live && l.kind !== "Adjustment" && !l.locked && !l.returned,
    return: !l.cancelled && (l.kind === "Receipt" || l.kind === "Release") && new Decimal(l.left).gt(0),
  };
}

// INV-9: a change log entry's fields, in form order. The read puts names in place of ids.
type Values = Record<string, unknown>;
const CHANGE_FIELDS: [string, (kind: string) => string, (v: Values) => unknown, (v: unknown) => string][] = [
  ["moved_on", () => "Date", (v) => v.moved_on, (v) => formatDate(String(v))],
  ["supplier_id", () => "Supplier", (v) => v.supplier_id, String],
  ["proof_kind", () => "Proof of purchase", (v) => v.proof_kind, String],
  ["proof_number", () => "Proof number", (v) => v.proof_number, String],
  ["job_order_number", () => "Job order", (v) => v.job_order_number, String],
  ["employee_id", (kind) => (kind === "Receipt" ? "Received by" : "Taken by"), (v) => v.employee_id, String],
  // Our rider or an outside delivery, never both, so the two read as one field.
  ["delivered", () => "Delivered by", (v) => v.delivered_by ?? v.delivered_by_name, String],
  ["reason", () => "Reason", (v) => v.reason, String],
  // A line's item change keeps the old item's name and size as text, so it reads after the item is deleted.
  ["item", () => "Item", (v) => v.item, String],
  ["removed", () => "Removed line", (v) => v.removed, (v) => {
    const r = v as { item: string; quantity: number; unit: string; line_total: number | null };
    return [r.item, `${Number(r.quantity).toLocaleString("en-US")} ${r.unit}`, r.line_total === null ? null : formatPeso(String(r.line_total))]
      .filter(Boolean).join(", ");
  }],
  ["quantity", () => "Quantity", (v) => v.quantity, (v) => Number(v).toLocaleString("en-US")],
  ["line_total", () => "Line total", (v) => v.line_total, (v) => formatPeso(String(v))],
  ["photo_path", (kind) => (kind === "Release" ? "Signed slip" : "Photo"), (v) => v.photo_path, String],
];

// INV-8, INV-9: field, old and new for each value a change touched. A photo's values are file paths.
export function changeLines(entry: { kind: string; old: Values; new: Values }) {
  const keys = Object.keys(entry.old);
  return CHANGE_FIELDS.filter(([key]) => (key === "delivered" ? keys.some((k) => k.startsWith("delivered_by")) : keys.includes(key)))
    .map(([key, label, pick, format]) => {
      const show = (v: Values) => { const value = pick(v); return value == null ? "—" : format(value); };
      return { field: label(entry.kind), old: show(entry.old), new: show(entry.new), ...(key === "photo_path" ? { file: true } : {}) };
    });
}
