"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { explainDbError, isId, type FormResult } from "@/lib/forms";
import { countResult } from "@/lib/inventory";
import { createClient } from "@/lib/supabase/server";

const rowsSchema = z.array(z.object({ id: z.string().refine(isId), item: z.string().refine(isId), counted: z.string().trim() })).min(1).max(2000);
const counted = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);

// `fields` holds each unsaved row's error and `results` each saved row's outcome, both by item id.
export type CountsResult = FormResult & { results?: Record<string, string> };

// INV-10 to INV-12: saves each filled row on its own, so one bad row doesn't stop the others.
// The browser's id per row makes a resubmit change nothing.
export async function saveCounts(rows: { id: string; item: string; counted: string }[]): Promise<CountsResult> {
  const parsed = rowsSchema.safeParse(rows);
  if (!parsed.success) return { error: "Refresh the page and try again." };

  const db = await createClient();
  const fields: Record<string, string> = {};
  const results: Record<string, string> = {};
  for (const row of parsed.data) {
    if (!counted.safeParse(row.counted).success) {
      fields[row.item] = "Enter 0 or more, with up to 2 decimals.";
      continue;
    }
    const saved = await db.rpc("inventory_save_count", { p_id: row.id, p_item: row.item, p_counted: Number(row.counted) });
    if (saved.error) {
      fields[row.item] = explainDbError(saved.error, "save this count");
      continue;
    }
    const { data, error } = await db.from("inventory_counts")
      .select("counted, balance, state, inventory_items!inner(unit)").eq("id", row.id).single();
    if (error) fields[row.item] = "Saved, but the result didn't load. Save again to see it.";
    else results[row.item] = countResult({ state: data.state, counted: String(data.counted), balance: String(data.balance) }, data.inventory_items.unit);
  }

  revalidatePath("/inventory", "layout");
  return { fields, results };
}

const yearEndSchema = z.object({
  id: z.string().refine(isId),
  stockroom: z.enum(["Materials", "Office"]),
  year: z.number().int().min(2026).max(2100),
  rows: rowsSchema,
});

// INV-10: sends a stockroom's Year-end count in one go. The database refuses it while an item has no number,
// a movement is dated after December 31 or a count is waiting; its messages say what to do next.
export async function sendYearEndCount(input: z.input<typeof yearEndSchema>): Promise<FormResult> {
  const parsed = yearEndSchema.safeParse(input);
  if (!parsed.success) return { error: "Refresh the page and try again." };
  const { id, stockroom, year, rows } = parsed.data;
  if (!rows.every((r) => counted.safeParse(r.counted).success)) return { error: "Enter 0 or more, with up to 2 decimals, for every item." };
  const db = await createClient();
  const { error } = await db.rpc("inventory_send_year_end_count", {
    p_id: id, p_stockroom: stockroom, p_year: year, p_rows: rows.map((r) => ({ ...r, counted: Number(r.counted) })),
  });
  if (error) return { error: explainDbError(error, "send the Year-end count") };
  revalidatePath("/inventory", "layout");
  return { ok: "Sent." };
}
