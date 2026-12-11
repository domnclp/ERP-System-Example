"use server";

import { revalidatePath } from "next/cache";
import { explainDbError, isId, type FormResult } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const KNOWN_ERRORS = { "already decided": "Someone already decided this count. Refresh the page." };

// INV-11: approving makes the count's adjustment; refusing changes nothing, so the item can be counted again.
export async function decideCount(id: string, approve: boolean): Promise<FormResult> {
  if (!isId(id) || typeof approve !== "boolean") return { error: "Refresh the page and try again.", at: Date.now() };
  const db = await createClient();
  const { error } = await db.rpc("inventory_decide_count", { p_count: id, p_approve: approve });
  if (error) return { error: explainDbError(error, "decide counts", KNOWN_ERRORS), at: Date.now() };
  revalidatePath("/inventory", "layout");
  return { ok: approve ? "Approved." : "Refused.", at: Date.now() };
}
