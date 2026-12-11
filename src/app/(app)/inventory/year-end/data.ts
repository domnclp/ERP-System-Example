import "server-only";
import { selectAll } from "@/lib/select-all";
import { createClient } from "@/lib/supabase/server";
import { yearEndList } from "@/lib/year-end";
import { loadAverageRows, loadItems } from "../data";

export type Stockroom = "Office" | "Materials";

const names = async (ids: string[]) => {
  const db = await createClient();
  const { data, error } = ids.length ? await db.rpc("admin_names", { p_ids: ids }) : { data: [], error: null };
  if (error) throw error;
  return new Map((data ?? []).map((n) => [n.user_id, n.display_name]));
};

// INV-10, INV-20: each stockroom's Year-end count for a year: sent with nothing waiting is done.
export async function loadYearEndStates(year: number) {
  const db = await createClient();
  const { data, error } = await db.from("inventory_year_end_counts")
    .select("stockroom, inventory_counts(state)").eq("year", year).eq("inventory_counts.state", "waiting");
  if (error) throw error;
  const sent = new Map(data.map((y) => [y.stockroom, y.inventory_counts.length ? "waiting" as const : "done" as const]));
  return (s: Stockroom) => sent.get(s) ?? ("not started" as const);
}

// INV-20: the list as it would be saved now, from the moving weighted average at Dec 31, with its warnings.
export async function loadYearEndPreview(year: number) {
  const [items, rows] = await Promise.all([loadItems(), loadAverageRows()]);
  const byItem = new Map(rows);
  return yearEndList(items.map((i) => ({ ...i, archived: i.archivedAt !== null, rows: byItem.get(i.id) ?? [] })), year);
}

// INV-20: every saved list, newest year first.
export async function loadSavedLists() {
  const db = await createClient();
  const { data, error } = await db.from("inventory_year_end_lists").select("year, saved_by, saved_at").order("year", { ascending: false });
  if (error) throw error;
  const name = await names(data.map((l) => l.saved_by));
  return data.map((l) => ({ year: l.year, savedAt: l.saved_at, savedBy: name.get(l.saved_by) ?? "An admin" }));
}

// INV-20: one saved list with its lines. The unit cost reads as text, so the unrounded average keeps every digit. Null when there's none for the year.
export async function loadSavedList(year: number) {
  const db = await createClient();
  const { data: list, error } = await db.from("inventory_year_end_lists").select("id, year, saved_by, saved_at").eq("year", year).maybeSingle();
  if (error) throw error;
  if (!list) return null;
  const [lines, name] = await Promise.all([
    selectAll((from, to) => db.from("inventory_year_end_list_lines").select("item_id, stockroom, item, unit, quantity, unit_cost::text, total_cost")
      .eq("list_id", list.id).order("id").range(from, to)),
    names([list.saved_by]),
  ]);
  if (lines.error) throw lines.error;
  return {
    year: list.year, savedAt: list.saved_at, savedBy: name.get(list.saved_by) ?? "An admin",
    lines: lines.data.map((l) => ({
      itemId: l.item_id, stockroom: l.stockroom, item: l.item, unit: l.unit, quantity: String(l.quantity),
      unitCost: l.unit_cost, totalCost: Number(l.total_cost).toFixed(2),
    })),
  };
}

export type YearEndLine = Awaited<ReturnType<typeof loadYearEndPreview>>["lines"][number];
