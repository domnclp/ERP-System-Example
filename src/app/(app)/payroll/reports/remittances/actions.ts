"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { explainDbError, type FormResult, typedValues } from "@/lib/forms";

const Context = z.object({
  agency: z.enum(["sss", "philhealth", "pagibig"]),
  month: z.string().regex(/^\d{4}-\d{2}-01$/),
});
const RemittanceInput = z.object({
  paidOn: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date paid."),
  referenceNo: z.string().trim().min(1, "Enter the reference number.").max(40, "Keep the reference number to 40 characters."),
  note: z.string().trim().max(300, "Keep the note under 300 characters."),
});
const KNOWN_ERRORS = {
  remittances_reference_no_length: "Enter a reference number of up to 40 characters.",
};

// Records or changes an agency's remittance for a month (PAY-21). The database
// refuses it until the month's second cutoff is approved, and checks the date.
export async function recordRemittance(ctx: { agency: string; month: string }, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["paidOn", "referenceNo", "note"]);
  const where = Context.safeParse(ctx);
  if (!where.success) return { error: "That month or agency wasn't found.", at: Date.now() };
  const parsed = RemittanceInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("remittances")
    .upsert(
      { ...where.data, paid_on: parsed.data.paidOn, reference_no: parsed.data.referenceNo, note: parsed.data.note || null },
      { onConflict: "agency,month" },
    )
    .select("id");
  if (error) return { error: explainDbError(error, "record remittances", KNOWN_ERRORS), values: typed, at: Date.now() };
  if (!data?.length) return { error: "You don't have permission to record remittances.", values: typed, at: Date.now() };

  revalidatePath("/payroll/reports/remittances");
  revalidatePath("/payroll/reports");
  return { ok: "Remittance saved.", at: Date.now() };
}
