import { alphalistCsv, alphalistDat, alphalistFileName, employerKeys, MISSING_TIN } from "@/lib/alphalist";
import { annualReturnPlacements } from "@/lib/annual-return-form";
import { getCurrentAdmin } from "@/lib/auth";
import { MONTHS } from "@/lib/dates";
import { FORMS, fillForm } from "@/lib/pdf/form-filler";
import { createClient } from "@/lib/supabase/server";
import { csvResponse, logDownload, pdfResponse } from "../../../../exports";
import { loadSavedPayslips } from "../../../../payslips";
import { loadMonthlyWithheld } from "../../../report-data";
import { loadAlphalist } from "../../data";

const failed = () => new Response("Couldn't load the report. Try again.", { status: 503 });

// The year's alphalist (BIR 1604-C, PAY-21): alphalist.dat for BIR's
// Validation Module, schedule-1.csv and schedule-2.csv to type in from, and
// bir-1604c.pdf, BIR's own return. Needs Payroll Export; each download is
// logged as the alphalist's for the year.
export async function GET(req: Request, ctx: RouteContext<"/payroll/reports/alphalist/export/[file]">) {
  const { file } = await ctx.params;
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "export")) return new Response("Exporting payroll needs the Payroll Export permission.", { status: 403 });
  const year = Number(new URL(req.url).searchParams.get("year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return new Response("Choose a year.", { status: 400 });
  if (file === "bir-1604c.pdf") return annualReturn(year);
  const schedule = file === "schedule-1.csv" ? 1 : file === "schedule-2.csv" ? 2 : null;
  if (file !== "alphalist.dat" && !schedule) return new Response("Not found", { status: 404 });

  const report = await loadAlphalist(year).catch(() => null);
  if (!report) return failed();
  const keys = employerKeys(report.employerTin);
  const employees = report.employees.map((r) => r.e);

  if (schedule) {
    await logDownload("alphalist", `${year}-01-01`);
    return csvResponse(alphalistCsv(year, keys, employees, schedule), `alphalist-${year}-schedule-${schedule}.csv`);
  }
  if (!keys) return new Response(MISSING_TIN, { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  await logDownload("alphalist", `${year}-01-01`);
  return new Response(alphalistDat(year, keys, employees), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${alphalistFileName(keys, year)}"`,
      "Cache-Control": "no-store",
    },
  });
}

// BIR's own Annual information return (BIR 1604-C) for the year, once
// December 16–31 is approved (PAY-21): each month's 1601-C item 25 with its
// recorded BIR filing, and item 11 Yes when December 16–31's year-end tax adjustment refunded anyone.
async function annualReturn(year: number) {
  const supabase = await createClient();
  const [withheld, decemberSlips, { data: december, error: decemberError }, { data: open, error: openError }, { data: filings, error: filingsError }, { data: employer, error }] = await Promise.all([
    loadMonthlyWithheld(year).catch(() => null),
    loadSavedPayslips(`${year}-12-01`, `${year}-12-01`).catch(() => null),
    supabase.from("cutoffs").select("id, pay_day").eq("pay_month", `${year}-12-01`).eq("half", "month_end").is("archived_at", null).in("status", ["approved", "locked"]).maybeSingle(),
    // A cutoff of the year not yet approved would leave its month's tax off.
    supabase.from("cutoffs").select("pay_month").is("archived_at", null).gte("pay_month", `${year}-01-01`).lte("pay_month", `${year}-12-01`).not("status", "in", "(approved,locked)").order("pay_month").limit(1),
    supabase.from("remittances").select("month, paid_on, reference_no").eq("agency", "bir").gte("month", `${year}-01-01`).lte("month", `${year}-12-01`),
    supabase.from("employer").select("registered_name, business_name, tin, rdo_code, address, zip_code, phone_numbers, email, certificate_signer_name, certificate_signer_title").maybeSingle(),
  ]);
  if (!withheld || !decemberSlips || decemberError || openError || filingsError || error) return failed();
  if (!december) return new Response("Approve December 16–31 first.", { status: 409 });
  if (open.length) return new Response(`Approve ${MONTHS[Number(open[0]!.pay_month.slice(5, 7)) - 1]}'s cutoffs first.`, { status: 409 });
  // A refund on December 16–31's year-end tax adjustment (PAY-23); a leaver's final-pay refund earlier in the year doesn't count, since 11A is this pay day.
  const refunded = decemberSlips.some((s) => s.cutoffId === december.id && s.payslip.yearEnd && s.payslip.withholdingTax.lessThan(0));
  const page = annualReturnPlacements({
    year,
    withheld,
    filed: Array.from({ length: 12 }, (_, i) => {
      const f = filings.find((x) => x.month === `${year}-${String(i + 1).padStart(2, "0")}-01`);
      return f ? { filedOn: f.paid_on, referenceNo: f.reference_no } : null;
    }),
    refundedOn: refunded ? december.pay_day : null,
    employer: {
      tin: employer?.tin ?? null,
      rdoCode: employer?.rdo_code ?? null,
      name: employer?.registered_name?.trim() || employer?.business_name?.trim() || null,
      address: employer?.address ?? null,
      zipCode: employer?.zip_code ?? null,
      phone: employer?.phone_numbers ?? null,
      email: employer?.email ?? null,
    },
    signer: { name: employer?.certificate_signer_name ?? null, title: employer?.certificate_signer_title ?? null },
  });
  const bytes = await fillForm(FORMS.bir1604c, [page], `BIR 1604-C ${year}`);
  await logDownload("alphalist", `${year}-01-01`);
  return pdfResponse(bytes, `bir-1604c-${year}.pdf`);
}
