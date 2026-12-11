import "server-only";
import { itemLabel } from "@/lib/inventory";
import { peso, sum } from "@/lib/money";
import type { Receipt } from "@/lib/receipts";
import { selectAll } from "@/lib/select-all";
import { createClient } from "@/lib/supabase/server";
import { loadClosedThrough } from "../data";

type Scope = { from: string; to: string } | { supplierId: string; supplier: string } | { receiptId: string };

// INV-5: receipts with their lines, prices and the returns to supplier linked to them, newest first.
// One month, one supplier over all months (supplier names are unique), or one receipt.
// A cancelled receipt is listed with who cancelled it, when and why; a cancelled return isn't (INV-9).
// Names come through `inventory_report_lines`, so the receiver shows without Employees View.
export async function loadReceipts(scope: Scope): Promise<Receipt[]> {
  const db = await createClient();
  const [lines, totals, returns, closedThrough] = await Promise.all([
    selectAll((a, b) => {
      const q = "from" in scope ? db.rpc("inventory_report_lines", { p_from: scope.from, p_to: scope.to })
        : "supplier" in scope ? db.rpc("inventory_report_lines", {}).eq("supplier", scope.supplier)
          : db.rpc("inventory_report_lines", {}).eq("movement_id", scope.receiptId);
      return q.eq("kind", "Receipt").order("line_id").range(a, b);
    }),
    selectAll((a, b) => {
      const q = db.from("inventory_movement_lines").select("id, line_total, movement_id, inventory_movements!inner(kind, moved_on, supplier_id)")
        .eq("inventory_movements.kind", "Receipt").not("line_total", "is", null);
      return ("from" in scope ? q.gte("inventory_movements.moved_on", scope.from).lte("inventory_movements.moved_on", scope.to)
        : "supplier" in scope ? q.eq("inventory_movements.supplier_id", scope.supplierId)
          : q.eq("movement_id", scope.receiptId)).order("id").range(a, b);
    }),
    // Returns to supplier are few, so all of them are read and matched to the receipts here.
    selectAll((a, b) => db.from("inventory_movement_lines").select("id, item_id, quantity, inventory_movements!inner(kind, linked_id, moved_on)")
      .eq("inventory_movements.kind", "Return to supplier").is("inventory_movements.cancelled_at", null).order("id").range(a, b)),
    loadClosedThrough(),
  ]);
  if (lines.error) throw lines.error;
  if (totals.error) throw totals.error;
  if (returns.error) throw returns.error;
  const lineTotal = new Map(totals.data.map((l) => [l.id, String(l.line_total)]));

  const receipts = new Map<string, Receipt>();
  const recordedAt = new Map<string, string>();
  for (const l of lines.data) {
    const r = receipts.get(l.movement_id) ?? {
      id: l.movement_id, date: l.moved_on, supplier: l.supplier, proofKind: l.proof_kind,
      proofNumber: l.proof_number, photo: l.photo_path, receiver: l.employee, lines: [], returned: [],
      cancelled: l.cancelled_at ? { at: l.cancelled_at, by: l.cancelled_by, reason: l.cancel_reason } : null, locked: l.locked,
      closed: !!closedThrough && l.moved_on <= closedThrough,
    };
    r.lines.push({ itemId: l.item_id, item: itemLabel({ name: l.item, size: l.size }), unit: l.unit, quantity: String(l.quantity), total: lineTotal.get(l.line_id) ?? null });
    receipts.set(l.movement_id, r);
    recordedAt.set(l.movement_id, l.recorded_at);
  }
  for (const l of returns.data) {
    const r = receipts.get(l.inventory_movements.linked_id ?? "");
    const line = r?.lines.find((x) => x.itemId === l.item_id);
    if (r && line) r.returned.push({ item: line.item, unit: line.unit, quantity: String(l.quantity), date: l.inventory_movements.moved_on });
  }
  return [...receipts.values()]
    .toSorted((a, b) => b.date.localeCompare(a.date) || recordedAt.get(b.id)!.localeCompare(recordedAt.get(a.id)!))
    .map((r) => ({ ...r, returned: r.returned.toSorted((a, b) => a.date.localeCompare(b.date)) }));
}

// INV-5: what the receipts in some days cost, for the month's comparison. Cancelled receipts count for nothing (INV-9).
export async function loadSpend(from: string, to: string) {
  const db = await createClient();
  const { data, error } = await selectAll((a, b) => db.from("inventory_movement_lines").select("id, line_total, inventory_movements!inner(kind, moved_on)")
    .eq("inventory_movements.kind", "Receipt").is("inventory_movements.cancelled_at", null).not("line_total", "is", null)
    .gte("inventory_movements.moved_on", from).lte("inventory_movements.moved_on", to).order("id").range(a, b));
  if (error) throw error;
  return sum(data.map((l) => l.line_total!));
}

// INV-5: each supplier's receipts, total spent and last receipt date, over all months. Cancelled receipts count for nothing (INV-9).
export async function loadSupplierTotals() {
  const db = await createClient();
  const { data, error } = await selectAll((a, b) => db.from("inventory_supplier_totals").select("supplier_id, receipts, spent, last").order("supplier_id").range(a, b));
  if (error) throw error;
  return new Map(data.map((t) => [t.supplier_id ?? "", { receipts: t.receipts!, spent: peso(t.spent!).toFixed(2), last: t.last! }]));
}
