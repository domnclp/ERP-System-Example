import "server-only";
import { itemLabel } from "@/lib/inventory";
import { selectAll } from "@/lib/select-all";
import { createClient } from "@/lib/supabase/server";

// INV-11: every waiting count, oldest first, with who counted it.
export async function loadWaitingCounts() {
  const db = await createClient();
  const { data, error } = await selectAll((from, to) => db.from("inventory_counts")
    .select("id, counted, balance, counted_by, counted_at, inventory_items!inner(id, name, size, unit)")
    .eq("state", "waiting").order("id").range(from, to));
  if (error) throw error;
  const ids = [...new Set(data.map((c) => c.counted_by))];
  const names = ids.length ? await db.rpc("admin_names", { p_ids: ids }) : { data: [], error: null };
  if (names.error) throw names.error;
  const name = new Map((names.data ?? []).map((n) => [n.user_id, n.display_name]));
  return data
    .sort((a, b) => a.counted_at.localeCompare(b.counted_at))
    .map((c) => ({
      id: c.id, itemId: c.inventory_items.id, item: itemLabel(c.inventory_items), unit: c.inventory_items.unit,
      counted: String(c.counted), balance: String(c.balance), countedById: c.counted_by, countedBy: name.get(c.counted_by) ?? "An admin", countedAt: c.counted_at,
    }));
}
