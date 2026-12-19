"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lastName } from "@/lib/names";
import { type FormResult, explainDbError, isId } from "@/lib/forms";
import type { Agency } from "@/lib/contributions";
import { formatDayMonth } from "@/lib/dates";
import { formatPeso, peso } from "@/lib/money";
import { nextRateStart, rateOn } from "@/lib/rates";
import { TABLE_LABELS, contributionRowsFrom, taxKindOf, withholdingRowsFrom } from "@/lib/table-rows";

// A new minimum wage version (contribution-split ticket 04). Every regular
// below it gets a new rate at the minimum from the next cutoff's first day
// (or the day after the last cutoff), so no regular stays under it. Days already
// paid at the old rate inside a cutoff come back as a wage differential on
// the next cutoff, worked out with the payslips (lib/cutoff-payroll.ts).
export async function addMinimumWage(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = { dailyRate: String(formData.get("dailyRate") ?? "").trim(), effectiveDate: String(formData.get("effectiveDate") ?? "").trim() };
  const parsed = z
    .object({
      dailyRate: z.string().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter the minimum wage in pesos, like 695 or 695.50.").refine((v) => Number(v) > 0, "The minimum wage must be more than ₱0."),
      effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date the wage order starts."),
    })
    .safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  const { dailyRate, effectiveDate } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("minimum_wages").insert({ daily_rate: Number(dailyRate), effective_date: effectiveDate });
  if (error) {
    const sentence = error.message.includes("minimum_wages_one_per_date")
      ? "Another minimum wage already starts on that date."
      : explainDbError(error, "change the minimum wage");
    return { error: sentence, values: typed, at: Date.now() };
  }

  const [{ data: cutoffs }, { data: people }, { data: rates }, { data: ownEmployeeId }] = await Promise.all([
    supabase.from("cutoffs").select("period_start, period_end, status").is("archived_at", null),
    supabase.from("employees").select("id, first_name, last_name, name_extension").eq("employment_type", "regular").neq("status", "separated").is("archived_at", null),
    supabase.from("employee_rates").select("employee_id, daily_rate, effective_date").is("archived_at", null),
    supabase.rpc("own_employee_id"),
  ]);
  const all = (cutoffs ?? []).map((c) => ({ periodStart: c.period_start, periodEnd: c.period_end, status: c.status }));
  const next = all.filter((c) => c.periodStart >= effectiveDate).sort((a, b) => (a.periodStart < b.periodStart ? -1 : 1))[0];
  revalidatePath("/payroll", "layout");
  revalidatePath("/employees", "layout");
  if (next && next.status !== "open") {
    const ownRegular = (people ?? []).some((e) => e.id === ownEmployeeId);
    return {
      ok: `Saved. The next cutoff isn't open, so raise the regulars below ${formatPeso(peso(dailyRate))} by hand on a later cutoff.${ownRegular ? " Ask another admin with Payroll access to raise yours." : ""}`,
      at: Date.now(),
    };
  }
  const from = nextRateStart(effectiveDate, all);
  const minimum = peso(dailyRate);
  const below = (people ?? []).filter((e) => {
    const rate = rateOn(from, (rates ?? []).filter((r) => r.employee_id === e.id).map((r) => ({ dailyRate: r.daily_rate, effectiveDate: r.effective_date })));
    return rate && rate.dailyRate.lessThan(minimum);
  });
  // Nobody raises their own rate (ACC-3): another admin with Payroll access does it.
  const ownBelow = below.some((e) => e.id === ownEmployeeId);
  const raise = below.filter((e) => e.id !== ownEmployeeId);
  const ownNote = ownBelow ? " Your own rate is below it too. Ask another admin with Payroll access to raise it." : "";
  if (!raise.length) return { ok: `Saved.${ownNote || " No regular is below it."}`, at: Date.now() };
  const { error: raiseError } = await supabase
    .from("employee_rates")
    .insert(raise.map((e) => ({ employee_id: e.id, daily_rate: minimum.toNumber(), effective_date: from })));
  if (raiseError) return { error: `Saved, but the raises couldn't be added: ${explainDbError(raiseError, "change pay rates")}`, at: Date.now() };
  return {
    ok: `Saved. Raised to ${formatPeso(minimum)} from ${formatDayMonth(from)}: ${raise.map((e) => `${e.first_name} ${lastName(e)}`).join(", ")}.${ownNote}`,
    at: Date.now(),
  };
}

export type TableKind = Agency | "withholding" | "annual_tax";

const KNOWN_ERRORS = {
  contribution_tables_one_per_date: "Another version already starts on that date. Pick another date, or edit that version.",
  withholding_tables_one_per_date: "Another version already starts on that date. Pick another date, or edit that version.",
};
const Input = z.object({
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date this version starts."),
  rows: z.array(z.record(z.string(), z.string())),
});

// Saves a contribution or withholding table version: a fix to an unused one
// (versionId), or a new one. The rows pass the same checks as an upload; the
// guard trigger refuses a version approved payroll used or would use.
export async function saveTableVersion(table: TableKind, versionId: string | null, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (typeof table !== "string" || !Object.hasOwn(TABLE_LABELS, table)) return { error: "Refresh the page and try again.", at: Date.now() };
  let rows: unknown;
  try {
    rows = JSON.parse(String(formData.get("rows") ?? "[]"));
  } catch {
    rows = null;
  }
  const parsed = Input.safeParse({ effectiveDate: formData.get("effectiveDate"), rows });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the rows and try again.", at: Date.now() };
  if (versionId && !isId(versionId)) return { error: "That version wasn't found.", at: Date.now() };

  const taxKind = taxKindOf(table);
  const checked = taxKind ? withholdingRowsFrom(parsed.data.rows) : contributionRowsFrom(parsed.data.rows);
  if ("errors" in checked) return { error: checked.errors.join("\n"), at: Date.now() };

  const supabase = await createClient();
  const values = { effective_date: parsed.data.effectiveDate, rows: checked.rows as never };
  const { data, error } =
    taxKind
      ? versionId
        ? await supabase.from("withholding_tables").update(values).eq("id", versionId).eq("kind", taxKind).select("id")
        : await supabase.from("withholding_tables").insert({ ...values, kind: taxKind }).select("id")
      : versionId
        ? await supabase.from("contribution_tables").update(values).eq("id", versionId).eq("agency", table as Agency).select("id")
        : await supabase.from("contribution_tables").insert({ ...values, agency: table as Agency }).select("id");
  if (error) return { error: explainDbError(error, "save this table", KNOWN_ERRORS), at: Date.now() };
  if (!data?.length) return { error: "You don't have permission to change deduction tables.", at: Date.now() };

  revalidatePath("/payroll", "layout");
  redirect("/payroll/deductions");
}
