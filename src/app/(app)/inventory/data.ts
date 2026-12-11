import "server-only";
import { selectAll } from "@/lib/select-all";
import type Decimal from "decimal.js";
import { cache } from "react";
import { shiftMonth, todayInManila } from "@/lib/dates";
import { peso } from "@/lib/money";
import { averageAt, itemLabel, monthEndValues, movingAverages, returnable, YEAR_END_LIST } from "@/lib/inventory";
import { createClient } from "@/lib/supabase/server";

export type InventoryItem = {
  id: string; name: string; size: string | null; label: string; unit: string; category: string; stockroom: "Office" | "Materials";
  balance: string; reorderLevel: string | null; archivedAt: string | null;
};

const byNameAndSize = (a: { name: string; size: string | null }, b: { name: string; size: string | null }) =>
  a.name.localeCompare(b.name) || (a.size ?? "").localeCompare(b.size ?? "", "en", { numeric: true });

// INV-4: when the item's first count that wasn't refused was made, or null. It locks the unit and stockroom.
export async function loadFirstCount(item: string) {
  const db = await createClient();
  const { data, error } = await db.from("inventory_counts").select("counted_at")
    .eq("item_id", item).neq("state", "refused").order("counted_at").limit(1).maybeSingle();
  if (error) throw error;
  return data?.counted_at ?? null;
}

// REC-1: which of these items are on a movement line (cancelled ones included) or a count. Those can't be deleted.
export async function loadUsedItems(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const db = await createClient();
  const [lines, counts] = await Promise.all([
    selectAll((from, to) => db.from("inventory_movement_lines").select("item_id").in("item_id", ids).order("id").range(from, to)),
    selectAll((from, to) => db.from("inventory_counts").select("item_id").in("item_id", ids).order("id").range(from, to)),
  ]);
  if (lines.error || counts.error) throw lines.error ?? counts.error;
  return new Set([...lines.data, ...counts.data].map((r) => r.item_id));
}

export async function loadCategories() {
  const db = await createClient();
  const { data, error } = await db.from("inventory_categories").select("id, name, stockroom").order("position");
  if (error) throw error;
  return data;
}

// INV-3, INV-4: every item with its category, stockroom and balance, in stockroom and category order.
export async function loadItems(): Promise<InventoryItem[]> {
  const db = await createClient();
  const [items, balances] = await Promise.all([
    selectAll((from, to) => db.from("inventory_items")
      .select("id, name, size, unit, reorder_level, archived_at, inventory_categories!inner(name, stockroom, position)")
      .order("id").range(from, to)),
    selectAll((from, to) => db.from("inventory_balances").select("item_id, balance").order("item_id").range(from, to)),
  ]);
  if (items.error || balances.error) throw items.error ?? balances.error;

  const balance = new Map(balances.data.map((b) => [b.item_id, String(b.balance ?? 0)]));
  return items.data
    .sort((a, b) => a.inventory_categories.position - b.inventory_categories.position || byNameAndSize(a, b))
    .map((i) => ({
      id: i.id, name: i.name, size: i.size, label: itemLabel(i), unit: i.unit, category: i.inventory_categories.name,
      stockroom: i.inventory_categories.stockroom, balance: balance.get(i.id) ?? "0",
      reorderLevel: i.reorder_level === null ? null : String(i.reorder_level), archivedAt: i.archived_at,
    }));
}

// INV-13: each item's unit price on its newest receipt that isn't cancelled, as a hint on Receive Items.
export async function loadLastPrices() {
  const db = await createClient();
  const { data, error } = await selectAll((from, to) => db.from("inventory_last_prices").select("item_id, unit_price").order("item_id").range(from, to));
  if (error) throw error;
  return Object.fromEntries(data.map((p) => [p.item_id!, peso(p.unit_price!).toFixed(2)]));
}

const OUT: string[] = ["Release", "Return to supplier", "Write-off"];

// INV-20: the latest saved Year-end list's Dec 31, or null. Movements on or before it are closed (ADR 0008).
export const loadClosedThrough = cache(async () => {
  const db = await createClient();
  const { data, error } = await db.from("inventory_year_end_lists").select("year").order("year", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data ? `${data.year}-12-31` : null;
});

// INV-20: the saved Year-end list the averages start from: the latest before the value chart's 12 months, so every
// month end there has its lines. Null before any list. Receipts dated on or before its Dec 31 get no price check (INV-5).
export const loadAverageStart = cache(async () => {
  const db = await createClient();
  const window = shiftMonth(todayInManila().slice(0, 7), -11);
  const { data, error } = await db.from("inventory_year_end_lists").select("id, year")
    .lt("year", Number(window.slice(0, 4))).order("year", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data ? { id: data.id, since: `${data.year}-12-31` } : null;
});

// INV-1: every item's movement lines through the moving weighted average, by item. Once per request.
// INV-20: each item starts from its line on `loadAverageStart`'s list, and only lines dated after it are read.
// Before any list, every line.
export const loadAverageRows = cache(async () => {
  const db = await createClient();
  const start = await loadAverageStart();
  const since = start?.since ?? null;
  const read = (movements?: string[]) => selectAll((from, to) => {
    const lines = db.from("inventory_movement_lines")
      .select("id, movement_id, item_id, quantity, line_total, inventory_movements!inner(kind, moved_on, recorded_at, cancelled_at, linked_id)");
    return (movements ? lines.in("movement_id", movements) : since ? lines.gt("inventory_movements.moved_on", since) : lines).order("id").range(from, to);
  });
  const toLines = (data: NonNullable<Awaited<ReturnType<typeof read>>["data"]>) => data.map((l) => {
    const m = l.inventory_movements;
    return {
      id: l.id, itemId: l.item_id, movementId: l.movement_id, linkedId: m.linked_id, kind: m.kind as string, movedOn: m.moved_on, recordedAt: m.recorded_at,
      // The same sign as `inventory_balances`.
      quantity: String(OUT.includes(m.kind) ? -l.quantity : l.quantity),
      lineTotal: l.line_total === null ? null : String(l.line_total), cancelled: m.cancelled_at !== null, unitCost: null as string | null,
    };
  });
  const [after, starts] = await Promise.all([
    read(),
    // The unit cost as text, so the unrounded average keeps every digit.
    start ? selectAll((from, to) => db.from("inventory_year_end_list_lines").select("id, item_id, quantity, unit_cost::text")
      .eq("list_id", start.id).order("id").range(from, to)) : null,
  ]);
  if (after.error || starts?.error) throw after.error ?? starts!.error;
  const lines = toLines(after.data);
  // A return to supplier after the list goes out at its receipt's price, even when that receipt is in a closed year.
  const seen = new Set(lines.map((l) => l.movementId));
  const receipts = [...new Set(lines.flatMap((l) => (l.kind === "Return to supplier" && l.linkedId && !seen.has(l.linkedId) ? [l.linkedId] : [])))];
  if (receipts.length) {
    const earlier = await read(receipts);
    if (earlier.error) throw earlier.error;
    lines.push(...toLines(earlier.data));
  }
  // An item at 0 on that Dec 31 has no list line, so it starts at 0 there: a closed-year receipt line read for a
  // return then only prices the return, as in `inventory_average_at`.
  const listed = new Map<string, { id: string; item_id: string; quantity: number; unit_cost: string | null }>(
    (starts?.data ?? []).map((s) => [s.item_id, s]));
  if (since) for (const itemId of new Set(lines.map((l) => l.itemId))) {
    if (!listed.has(itemId)) listed.set(itemId, { id: `start:${itemId}`, item_id: itemId, quantity: 0, unit_cost: null });
  }
  lines.push(...[...listed.values()].map((s) => ({
    id: s.id, itemId: s.item_id, movementId: s.id, linkedId: null, kind: YEAR_END_LIST, movedOn: since!, recordedAt: since!,
    quantity: String(s.quantity), lineTotal: null, cancelled: false, unitCost: s.unit_cost,
  })));
  return [...Map.groupBy(lines, (l) => l.itemId)].map(([itemId, item]) => [itemId, movingAverages(item)] as const);
});

// INV-1: each stockroom's stock value at each month's end, for Inventory value over time. Archived items count
// in the months they had stock.
export async function loadMonthEndValues(stockrooms: Map<string, "Office" | "Materials">) {
  const rows = await loadAverageRows();
  return monthEndValues(rows.map(([itemId, item]) => ({ stockroom: stockrooms.get(itemId)!, rows: item })), todayInManila());
}

// INV-1: each item's average unit price now. An item with no priced stock has none.
export async function loadAveragePrices() {
  return new Map((await loadAverageRows()).flatMap(([itemId, rows]) => {
    const { average } = averageAt(rows);
    return average ? [[itemId, average] as const] : [];
  }));
}

// INV-5: each item's average just before each receipt it's on, keyed "receipt:item", for Needs a look.
export async function loadAveragesBeforeReceipts() {
  const before = new Map<string, Decimal>();
  for (const [itemId, rows] of await loadAverageRows()) {
    for (const r of rows) {
      const key = `${r.movementId}:${itemId}`;
      // A receipt with two lines of the item: the average before its first.
      if (r.kind === "Receipt" && r.before && !before.has(key)) before.set(key, r.before);
    }
  }
  return before;
}

export async function loadSuppliers() {
  const db = await createClient();
  const { data, error } = await selectAll((from, to) =>
    db.from("inventory_suppliers").select("id, name, address, phone, contact_person, archived_at").order("name").range(from, to));
  if (error) throw error;
  return data;
}

// INV-5, INV-6: who can receive or take stock, without Employees View.
export async function loadReceivers() {
  const db = await createClient();
  const { data, error } = await db.rpc("inventory_employees");
  if (error) throw error;
  return data;
}

// INV-7, INV-8: every movement line of an item with the names its stock card shows.
// A return line also gets the receipt or release it is linked to. A cancelled line keeps its reason, who and when.
export async function loadStockCard(itemId: string) {
  const db = await createClient();
  const { data, error } = await selectAll((from, to) =>
    db.rpc("inventory_stock_card", { p_item: itemId }).order("line_id").range(from, to));
  if (error) throw error;
  const returns = [...new Set(data.filter((l) => l.kind === "Return to supplier" || l.kind === "Return from job").map((l) => l.movement_id))];
  const linked = new Map<string, string | null>();
  if (returns.length) {
    const { data: links, error: linkError } = await db.from("inventory_movements").select("id, linked_id").in("id", returns);
    if (linkError) throw linkError;
    for (const m of links) linked.set(m.id, m.linked_id);
  }
  return data.map((l) => ({
    id: l.line_id, movementId: l.movement_id, linkedId: linked.get(l.movement_id) ?? null,
    kind: l.kind, movedOn: l.moved_on, recordedAt: l.recorded_at, quantity: String(l.quantity),
    lineTotal: l.line_total === null ? null : String(l.line_total), supplier: l.supplier, proofKind: l.proof_kind,
    proofNumber: l.proof_number, photoPath: l.photo_path, employee: l.employee, jobOrder: l.job_order_number, reason: l.reason,
    cancelled: l.cancelled_at !== null, cancelledAt: l.cancelled_at, cancelledBy: l.cancelled_by, cancelReason: l.cancel_reason,
    locked: l.locked, returned: l.returned,
  }));
}

// INV-7: a receipt or release with each item on it and what is left to return. Nothing comes back on a cancelled
// one, and a cancelled return takes nothing.
export async function loadReturnSource(id: string) {
  const db = await createClient();
  const [movement, lines, back] = await Promise.all([
    db.from("inventory_movements").select("id, kind, moved_on, job_order_number, proof_kind, proof_number, inventory_suppliers(name)")
      .eq("id", id).in("kind", ["Receipt", "Release"]).is("cancelled_at", null).maybeSingle(),
    db.from("inventory_movement_lines").select("item_id, quantity, inventory_items!inner(name, size, unit)").eq("movement_id", id).order("id"),
    db.from("inventory_movement_lines").select("item_id, quantity, inventory_movements!inner(linked_id)").eq("inventory_movements.linked_id", id)
      .is("inventory_movements.cancelled_at", null),
  ]);
  if (movement.error || lines.error || back.error) throw movement.error ?? lines.error ?? back.error;
  const m = movement.data;
  if (!m) return null;
  return {
    id: m.id, kind: m.kind as "Receipt" | "Release", movedOn: m.moved_on, jobOrder: m.job_order_number,
    proofKind: m.proof_kind, proofNumber: m.proof_number, supplier: m.inventory_suppliers?.name ?? null,
    lines: returnable(
      lines.data.map((l) => ({ itemId: l.item_id, name: itemLabel(l.inventory_items), unit: l.inventory_items.unit, quantity: String(l.quantity) })),
      back.data.map((b) => ({ itemId: b.item_id, quantity: String(b.quantity) })),
    ),
  };
}

// INV-8, INV-15: every item's movement lines in a month, newest first, with the names and text the stock card shows.
// With a supplier: its receipts and returns to supplier over all months (INV-5). Supplier names are unique.
export async function loadMovements(range: { from: string; to: string } | { supplier: string }) {
  const db = await createClient();
  const [{ data, error }, changes] = await Promise.all([
    selectAll((from_, to_) => {
      const lines = "supplier" in range
        ? db.rpc("inventory_report_lines", {}).eq("supplier", range.supplier)
        : db.rpc("inventory_report_lines", { p_from: range.from, p_to: range.to });
      return lines.order("line_id").range(from_, to_);
    }),
    loadChanges(),
  ]);
  if (error) throw error;
  // INV-15: a line is changed when its movement or the line itself was.
  const changed = new Set(changes.map((c) => c.lineId ?? c.movementId));
  return data
    .toSorted((a, b) => b.moved_on.localeCompare(a.moved_on) || b.recorded_at.localeCompare(a.recorded_at))
    .map((l) => ({
      id: l.line_id, kind: l.kind, movedOn: l.moved_on, itemId: l.item_id, item: itemLabel({ name: l.item, size: l.size }), unit: l.unit,
      quantity: String(l.quantity), supplier: l.supplier, proofKind: l.proof_kind, proofNumber: l.proof_number,
      photoPath: l.photo_path, employee: l.employee, jobOrder: l.job_order_number, reason: l.reason,
      changed: changed.has(l.movement_id) || changed.has(l.line_id), cancelled: l.cancelled_at !== null,
    }));
}

export type Movement = Awaited<ReturnType<typeof loadMovements>>[number];

// INV-5: a supplier's name, or null when there is none with this id.
export async function loadSupplierName(id: string) {
  const db = await createClient();
  const { data, error } = await db.from("inventory_suppliers").select("name").eq("id", id).maybeSingle();
  if (error) throw error;
  return data?.name ?? null;
}

export type Change = {
  movementId: string; lineId: string | null; kind: string; item: string | null; old: Record<string, unknown>; new: Record<string, unknown>;
  changedBy: string | null; changedAt: string;
};

// INV-8, INV-9: each change with its old and new values, names in place of ids, oldest first.
// Without an item, every item's changes: they are few, since each is a fix by hand.
export async function loadChanges(itemId?: string): Promise<Change[]> {
  const db = await createClient();
  const { data, error } = await selectAll((from, to) =>
    db.rpc("inventory_stock_card_changes", itemId ? { p_item: itemId } : {})
      .order("changed_at").order("movement_id").order("line_id", { nullsFirst: true }).range(from, to));
  if (error) throw error;
  return data.map((c) => ({
    movementId: c.movement_id, lineId: c.line_id, kind: c.kind, item: c.item, old: c.old as Record<string, unknown>, new: c.new as Record<string, unknown>,
    changedBy: c.changed_by, changedAt: c.changed_at,
  }));
}

// INV-9: a movement as its Change form needs it, with the first count since it was recorded (waiting ones
// too, refused ones not), the same rule as `inventory_unchanged_after_count`. A count of any item on it
// locks its date; a count of a line's own item locks that line's quantity. A cancelled movement has none.
export async function loadMovementToChange(id: string) {
  const db = await createClient();
  const [movement, lines] = await Promise.all([
    db.from("inventory_movements")
      .select("id, kind, stockroom, moved_on, recorded_at, supplier_id, proof_kind, proof_number, photo_path, employee_id, delivered_by, delivered_by_name, job_order_number, reason")
      .eq("id", id).is("cancelled_at", null).maybeSingle(),
    db.from("inventory_movement_lines").select("id, item_id, quantity, line_total, inventory_items!inner(name, size, unit)").eq("movement_id", id).order("id"),
  ]);
  if (movement.error || lines.error) throw movement.error ?? lines.error;
  const m = movement.data;
  if (!m) return null;
  const counts = await db.from("inventory_counts").select("item_id, counted_at")
    .in("item_id", lines.data.map((l) => l.item_id)).neq("state", "refused").gt("counted_at", m.recorded_at)
    .order("counted_at");
  if (counts.error) throw counts.error;
  const firstCount = (item?: string) => counts.data.find((k) => !item || k.item_id === item)?.counted_at ?? null;
  return {
    id: m.id, kind: m.kind, movedOn: m.moved_on, supplierId: m.supplier_id, proofKind: m.proof_kind, proofNumber: m.proof_number,
    photoPath: m.photo_path, employeeId: m.employee_id, deliveredBy: m.delivered_by, deliveredByName: m.delivered_by_name,
    stockroom: m.stockroom, jobOrder: m.job_order_number, reason: m.reason,
    lockedAt: firstCount(),
    lines: lines.data.map((l) => ({
      id: l.id, itemId: l.item_id, item: itemLabel(l.inventory_items), unit: l.inventory_items.unit, quantity: String(l.quantity),
      total: l.line_total === null ? null : String(l.line_total), lockedAt: firstCount(l.item_id),
    })),
  };
}
