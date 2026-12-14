"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { explainDbError, type FormResult, typedValues } from "@/lib/forms";

const AGENCY = z.enum(["sss", "philhealth", "pagibig", "bir"]);
const Context = z.object({
  agency: AGENCY,
  month: z.string().regex(/^\d{4}-\d{2}-01$/),
});
const RemittanceInput = z.object({
  paidOn: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date."),
  referenceNo: z.string().trim().min(1, "Enter the reference number.").max(40, "Keep the reference number to 40 characters."),
  note: z.string().trim().max(300, "Keep the note under 300 characters."),
});
const KNOWN_ERRORS = {
  remittances_reference_no_length: "Enter a reference number of up to 40 characters.",
};

// Records or changes an agency's remittance, or BIR's filing, for a month
// (PAY-21). The database refuses it until the month's second cutoff is
// approved, and checks the date.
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
  return { ok: where.data.agency === "bir" ? "Filing saved." : "Remittance saved.", at: Date.now() };
}

const day = z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1).max(28)]);
const Rules = z.object({ sss: day, philhealth: day, pagibig: day, bir: day, december: day });

// Saves the four due-date rules (PAY-21). Only the Super Admin can; the
// database keeps the rest out.
export async function saveDueDateRules(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["sss", "philhealth", "pagibig", "bir", "december"]);
  const parsed = Rules.safeParse(typed);
  if (!parsed.success) return { error: "Choose a day from 1 to 28, or the last day.", values: typed, at: Date.now() };

  const supabase = await createClient();
  const { december, ...days } = parsed.data;
  const results = await Promise.all(
    Object.entries(days).map(([agency, d]) =>
      supabase
        .from("due_date_rules")
        .update({ day: d, ...(agency === "bir" ? { december_day: december } : {}) })
        .eq("agency", AGENCY.parse(agency))
        .select("agency"),
    ),
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) return { error: explainDbError(failed.error, "change due dates"), values: typed, at: Date.now() };
  if (results.some((r) => !r.data?.length)) return { error: "Only the Super Admin can change due dates.", values: typed, at: Date.now() };

  revalidatePath("/payroll/reports/remittances");
  revalidatePath("/payroll/reports");
  return { ok: "Due dates saved.", at: Date.now() };
}
