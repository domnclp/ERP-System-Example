"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { explainDbError, isId, type FormResult, typedValues } from "@/lib/forms";
import { peso, sum } from "@/lib/money";
import { loadThirteenthMonth } from "./yearly-data";

// The form names its 12 months m0 (January) to m11 (December).
const FIELDS = ["annualDays", "sickDays", ...Array.from({ length: 12 }, (_, i) => `m${i}`)];
const Days = z.coerce.number("Enter a number of days.").int("Enter whole days.").min(0, "Days can't be negative.").max(30, "At most 30 days.");

// The leave benefit's yearly days and hire-month table (PAY-9), on the Leave page.
export async function updateLeaveSettings(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, FIELDS);
  const parsed = z.array(Days).safeParse(FIELDS.map((f) => typed[f]));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  const [annual, sick, ...months] = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payroll_settings")
    .update({ leave_annual_days: annual, leave_sick_days: sick, leave_by_hire_month: months })
    .eq("id", true)
    .select("id");
  if (error || !data?.length) {
    return { error: error ? explainDbError(error, "change leave") : "You don't have permission to change leave.", values: typed, at: Date.now() };
  }
  revalidatePath("/payroll", "layout");
  revalidatePath("/attendance", "layout");
  revalidatePath("/employees", "layout");
  return { ok: "Leave saved.", at: Date.now() };
}

const pesos = (what: string) =>
  z.string().trim().regex(/^\d{1,9}(\.\d{1,2})?$/, `Enter the ${what} in pesos, like 120000 or 1500.50.`);
const PreviousEmployerInput = z.object({ taxablePay: pesos("taxable pay"), taxWithheld: pesos("tax withheld") });
const KNOWN_ERRORS = {
  previous_employer_pay_one_per_year: "These figures were just saved somewhere else. Reload the page and try again.",
};

// Sets what a previous employer paid and withheld in a year (PAY-23), from
// their Certificate of Compensation (BIR 2316). The database refuses a change
// once an approved year-end adjustment used them.
export async function setPreviousEmployerPay(ctx: { employeeId: string; year: number }, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["taxablePay", "taxWithheld"]);
  const parsed = PreviousEmployerInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  if (!isId(ctx.employeeId)) return { error: "That employee wasn't found.", at: Date.now() };
  if (!Number.isInteger(ctx.year) || ctx.year < 2020 || ctx.year > 2100) return { error: "Choose a year.", at: Date.now() };

  const supabase = await createClient();
  const values = { taxable_pay: peso(parsed.data.taxablePay).toNumber(), tax_withheld: peso(parsed.data.taxWithheld).toNumber() };
  const { data: existing, error: readError } = await supabase
    .from("previous_employer_pay")
    .select("id")
    .eq("employee_id", ctx.employeeId)
    .eq("year", ctx.year)
    .is("archived_at", null)
    .maybeSingle();
  if (readError) return { error: explainDbError(readError, "save these figures"), values: typed, at: Date.now() };
  const { data, error } = existing
    ? await supabase.from("previous_employer_pay").update(values).eq("id", existing.id).select("id")
    : await supabase.from("previous_employer_pay").insert({ ...values, employee_id: ctx.employeeId, year: ctx.year }).select("id");
  if (error) return { error: explainDbError(error, "save these figures", KNOWN_ERRORS), values: typed, at: Date.now() };
  if (!data?.length) return { error: "You don't have permission to change payroll.", values: typed, at: Date.now() };

  revalidatePath(`/employees/${ctx.employeeId}`);
  revalidatePath("/payroll", "layout");
  return { ok: "Saved.", at: Date.now() };
}

// Pay 13th month (PAY-8): saves every listed employee's amount owed as the
// year's 13th-month payment, in one go. The database refuses it before
// December's first cutoff is approved and allows one per employee and year.
// `total` is what the confirmation showed, so changed figures are never saved.
// Only the server pays (security week ticket 09): the admin's own session shows
// they hold Payroll Approve, then the secret-key client saves the amounts
// worked out here (adr/0001).
export async function payThirteenthMonth(year: number, total: string): Promise<FormResult> {
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return { error: "Choose a year.", at: Date.now() };
  if (typeof total !== "string" || !/^\d+(\.\d{1,2})?$/.test(total)) return { error: "Reload the page and check the amounts again.", at: Date.now() };
  const report = await loadThirteenthMonth(year);
  if (report.stage === "paid") return { error: `The 13th month for ${year} is already paid.`, at: Date.now() };
  if (report.stage === "earning") return { error: `Approve December's first cutoff of ${year} before paying the 13th month.`, at: Date.now() };
  const rows = report.rows.flatMap((r) => (r.payment && r.payment.amount.greaterThan(0) ? [{ employee: r.employee, payment: r.payment }] : []));
  if (!rows.length) return { error: `Nobody is owed a 13th month for ${year}.`, at: Date.now() };
  if (!sum(rows.map((r) => r.payment.amount)).equals(peso(total))) return { error: "The amounts changed. Reload the page and check them again.", at: Date.now() };

  const supabase = await createClient();
  const [{ data: allowed }, { data: claims }] = await Promise.all([
    supabase.rpc("has_permission", { p_module: "payroll", p_action: "approve" }),
    supabase.auth.getClaims(),
  ]);
  if (!allowed || !claims?.claims.sub) return { error: "You don't have permission to pay the 13th month.", at: Date.now() };
  const { data, error } = await createAdminClient().rpc("pay_thirteenth_month", {
    p_year: year,
    p_paid_by: claims.claims.sub,
    p_payments: rows.map(({ employee, payment }) => ({
      employee_id: employee.id,
      basic_pay: payment.basic.toFixed(2),
      estimated_days: payment.days,
      daily_rate: payment.dailyRate?.toFixed(2) ?? null,
      amount: payment.amount.toFixed(2),
    })),
  });
  if (error) return { error: explainDbError(error, "pay the 13th month", PAY_ERRORS), at: Date.now() };
  if (data !== rows.length) return { error: "Couldn't pay the 13th month. Try again.", at: Date.now() };
  revalidatePath("/payroll/reports/year-end");
  return { ok: `13th month for ${year} paid.`, at: Date.now() };
}

const PAY_ERRORS = {
  thirteenth_month_payments_employee_id_year_key: "The 13th month was just paid somewhere else. Reload the page.",
};
