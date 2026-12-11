"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { explainDbError, isId, type FormResult } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const decimal = z.string().regex(/^\d{1,12}(\.\d+)?$/);
const listSchema = z.object({
  year: z.number().int().min(2026).max(2100),
  lines: z.array(z.object({ item: z.string().refine(isId), quantity: decimal, unit_cost: decimal.nullable() })).max(20000),
});
export type ShownLine = z.infer<typeof listSchema>["lines"][number];

// INV-20: saves the year's list as the page showed it. The database checks Inventory Approve and both Year-end counts
// sent with nothing waiting, works out each line from its own average at Dec 31, and refuses lines that differ, so
// what was saved is what the approver saw.
export async function saveYearEndList(input: z.input<typeof listSchema>): Promise<FormResult> {
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) return { error: "Refresh the page and try again." };
  const db = await createClient();
  const { error } = await db.rpc("inventory_save_year_end_list", { p_id: randomUUID(), p_year: parsed.data.year, p_lines: parsed.data.lines });
  if (error) return { error: explainDbError(error, "save the Year-end list") };
  revalidatePath("/inventory", "layout");
  return { ok: "Saved." };
}
