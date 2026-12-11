"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { explainDbError, isId, typedValues, type FormResult } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const writeOffSchema = z.object({
  date: z.iso.date("Enter the write-off date."),
  quantity: z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter the quantity with up to 2 decimals.").refine((q) => Number(q) > 0, "Enter a quantity above 0."),
  reason: z.string().trim().min(1, "Enter the reason.").max(200, "Keep the reason under 200 characters."),
});
// The guard triggers' own messages (a balance below 0 with the stock there was, a date after today) already say what to fix.
const KNOWN_ERRORS = { inventory_movements_photo_path_key: "This photo is already on another movement. Choose the file again." };

// INV-7: a write-off removes one item's damaged stock at once, with a reason and a photo.
// The browser uploads the photo and makes the id, so a resubmit saves nothing twice.
export async function recordWriteOff(id: string, item: string, photo: string, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["date", "quantity", "reason"]);
  const parsed = writeOffSchema.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed };
  if (!photo) return { error: "Attach a photo of the damaged stock.", values: typed };
  if (!isId(id) || !isId(item)) return { error: "Refresh the page and try again.", values: typed };

  const db = await createClient();
  const { error } = await db.rpc("inventory_record_write_off", {
    p_id: id, p_item: item, p_date: parsed.data.date, p_quantity: Number(parsed.data.quantity), p_reason: parsed.data.reason, p_photo: photo,
  });
  if (error) return { error: explainDbError(error, "record write-offs", KNOWN_ERRORS), values: typed };

  revalidatePath("/inventory", "layout");
  return { ok: "Write-off saved." };
}
