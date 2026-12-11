import "server-only";
import { selectAll } from "@/lib/select-all";
import { createClient } from "@/lib/supabase/server";
import { loadItems } from "../data";

// INV-10: active items with their last count. The count is blind, so the available stock never leaves the server.
export async function loadCountItems() {
  const db = await createClient();
  const [items, status] = await Promise.all([
    loadItems(),
    selectAll((from, to) => db.from("inventory_count_status").select("item_id, last_counted_on, last_state").order("item_id").range(from, to)),
  ]);
  if (status.error) throw status.error;
  const last = new Map(status.data.map((s) => [s.item_id, s]));
  return items.filter((i) => !i.archivedAt).map(({ id, label, name, size, unit, category, stockroom }) => ({
    id, label, name, size, unit, category, stockroom,
    countedOn: last.get(id)?.last_counted_on ?? null, countState: last.get(id)?.last_state ?? null,
  }));
}

// INV-10: each stockroom's Year-end count for a year, with who sent it and when.
export async function loadYearEndCounts(year: number) {
  const db = await createClient();
  const { data, error } = await db.from("inventory_year_end_counts").select("stockroom, counted_by, counted_at").eq("year", year);
  if (error) throw error;
  const names = data.length ? await db.rpc("admin_names", { p_ids: data.map((y) => y.counted_by) }) : { data: [], error: null };
  if (names.error) throw names.error;
  const name = new Map((names.data ?? []).map((n) => [n.user_id, n.display_name]));
  return new Map(data.map((y) => [y.stockroom, { countedAt: y.counted_at, countedBy: name.get(y.counted_by) ?? "An admin" }]));
}
