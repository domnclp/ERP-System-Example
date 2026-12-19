import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentAdmin } from "@/lib/auth";
import { lastName } from "@/lib/names";
import { formatLongDate, formatLongPeriod } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { peso } from "@/lib/money";
import { ConsentDocument, type ConsentDoc } from "@/lib/pdf/documents";
import { rateOn } from "@/lib/rates";
import { createClient } from "@/lib/supabase/server";
import { loadReportHeader, pdfResponse } from "../../../exports";

// The consent form for a bale or an adjustment below ₱0 (PAY-6, PAY-20; Art. 113).
// Needs Payroll View. Printing records nothing.
export async function GET(_req: Request, ctx: RouteContext<"/payroll/consent/[kind]/[id]">) {
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "view")) return new Response("Printing a consent form needs the Payroll View permission.", { status: 403 });
  const { kind, id } = await ctx.params;
  if ((kind !== "bale" && kind !== "adjustment") || !isId(id)) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: row } =
    kind === "bale"
      ? await supabase.from("cash_advances").select("employee_id, cutoff_id, days, note, decision").eq("id", id).is("archived_at", null).maybeSingle()
      : await supabase.from("adjustments").select("employee_id, cutoff_id, amount, reason").eq("id", id).is("archived_at", null).maybeSingle();
  // A rejected bale and an adjustment of ₱0 or more aren't deducted: no form.
  if (!row || ("decision" in row && row.decision === "rejected") || ("amount" in row && !peso(row.amount).isNegative())) {
    return new Response("Not found", { status: 404 });
  }

  const [{ data: c }, { data: emp }, { data: rates }, loaded] = await Promise.all([
    supabase.from("cutoffs").select("period_start, period_end, pay_day").eq("id", row.cutoff_id).maybeSingle(),
    supabase.from("employees").select("first_name, last_name, name_extension, ...job_designations(job:name)").eq("id", row.employee_id).maybeSingle(),
    supabase.from("employee_rates").select("daily_rate, effective_date").eq("employee_id", row.employee_id).is("archived_at", null),
    loadReportHeader(),
  ]);
  if (!c || !emp) return new Response("Not found", { status: 404 });
  if (!loaded) return new Response("Couldn't load the consent form. Try again.", { status: 503 });

  let deduction: ConsentDoc["deduction"];
  if ("days" in row) {
    // The daily rate on the cutoff's last day, as the payslip prices the bale (PAY-6).
    const rate = rateOn(c.period_end, (rates ?? []).map((r) => ({ dailyRate: r.daily_rate, effectiveDate: r.effective_date })));
    if (!rate) return new Response("The cash advance can't be priced: no daily rate on the cutoff's last day. Add one on the employee's page.", { status: 409 });
    deduction = { kind: "bale", days: row.days, dailyRate: rate.dailyRate, note: row.note };
  } else {
    deduction = { kind: "adjustment", amount: peso(row.amount), reason: row.reason };
  }

  const doc: ConsentDoc = {
    company: loaded.header.company,
    employee: { name: `${emp.first_name} ${lastName(emp)}`, job: emp.job },
    period: formatLongPeriod(c.period_start, c.period_end),
    payDay: formatLongDate(c.pay_day),
    deduction,
  };
  return pdfResponse(await renderToBuffer(ConsentDocument({ doc })), `consent-${kind}-${c.period_start}.pdf`, true);
}
