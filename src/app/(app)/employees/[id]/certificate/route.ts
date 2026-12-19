import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentAdmin } from "@/lib/auth";
import { lastName } from "@/lib/names";
import { todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { CertificateDocument } from "@/lib/pdf/documents";
import { monthlySalary } from "@/lib/payslip";
import { rateOn } from "@/lib/rates";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { pdfResponse } from "../../../payroll/exports";
import { certificateNumber } from "@/lib/labels";

// REC-8: POST saves a certificate of employment print and sends the browser on to
// GET ?print=<id>, which only renders that saved print. A reload or a link renders
// it again and saves nothing; another site can't post here, since the session
// cookie isn't sent on a cross-site POST. Pay needs Payroll View; rates are read under the caller's RLS.
export async function POST(request: Request, ctx: RouteContext<"/employees/[id]/certificate">) {
  const { id } = await ctx.params;
  const withPay = (await request.formData()).get("pay") === "1";
  const loaded = await load(id, withPay, todayInManila());
  if (loaded instanceof Response) return loaded;

  // The database sets the number, who and when. The trigger sets print_year and
  // sequence, which the generated types still ask for.
  const row = { employee_id: id, with_pay: withPay } as TablesInsert<"certificate_prints">;
  const { data: print, error } = await (await createClient()).from("certificate_prints").insert(row).select("id").single();
  if (error || !print) return new Response("Couldn't save the certificate print. Try again.", { status: 503 });
  return Response.redirect(new URL(`/employees/${id}/certificate?print=${print.id}`, request.url), 303);
}

export async function GET(request: Request, ctx: RouteContext<"/employees/[id]/certificate">) {
  const { id } = await ctx.params;
  const printId = new URL(request.url).searchParams.get("print") ?? "";
  if (!isId(id) || !isId(printId)) return new Response("Not found", { status: 404 });
  const { data: print } = await (await createClient())
    .from("certificate_prints")
    .select("print_year, sequence, with_pay, printed_at")
    .eq("id", printId)
    .eq("employee_id", id)
    .maybeSingle();
  if (!print) return new Response("Not found", { status: 404 });
  // Issued on, and the pay, as of the print's own date.
  const issuedOn = todayInManila(new Date(print.printed_at));
  const loaded = await load(id, print.with_pay, issuedOn);
  if (loaded instanceof Response) return loaded;

  const { e, personal, l, monthlyPay } = loaded;
  const number = certificateNumber(print);
  const pdf = await renderToBuffer(
    CertificateDocument({
      doc: {
        letterhead: { businessName: l?.business_name ?? null, address: l?.address ?? null, phoneNumbers: l?.phone_numbers ?? null, email: l?.email ?? null, approvedBy: l?.approved_by_name ?? null },
        employee: { firstName: e.first_name, middleName: e.middle_name, lastName: lastName(e), sex: personal?.sex ?? null, job: e.job, hireDate: e.hire_date, separatedOn: e.status === "separated" ? e.separated_on : null },
        monthlyPay,
        issuedOn,
        number,
      },
    }),
  );
  return pdfResponse(pdf, `certificate-of-employment-${number}.pdf`, true);
}

// What a certificate needs, or the response that says why it can't be made.
async function load(id: string, withPay: boolean, on: string) {
  const me = await getCurrentAdmin();
  if (!me.can("employees", "view")) return new Response("Printing a certificate of employment needs the Employees View permission.", { status: 403 });
  if (withPay && !me.can("payroll", "view")) return new Response("Showing pay on a certificate needs the Payroll View permission.", { status: 403 });
  if (!isId(id)) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const [{ data: e }, { data: personal, error: personalError }, { data: letterhead, error: letterheadError }, { data: rates, error: ratesError }] = await Promise.all([
    supabase.from("employees").select("first_name, middle_name, last_name, name_extension, hire_date, status, separated_on, ...job_designations(job:name)").eq("id", id).maybeSingle(),
    supabase.from("employee_personal_details").select("sex").eq("employee_id", id).maybeSingle(),
    supabase.rpc("employer_letterhead").maybeSingle(),
    withPay ? supabase.from("employee_rates").select("daily_rate, effective_date").eq("employee_id", id).is("archived_at", null) : Promise.resolve({ data: [], error: null }),
  ]);
  if (!e) return new Response("Not found", { status: 404 });
  if (personalError || letterheadError || ratesError) return new Response("Couldn't load the certificate. Try again.", { status: 503 });
  const hireDate = e.hire_date;
  if (!hireDate) return new Response("The certificate needs a hire date. Add it on the employee's page.", { status: 409 });
  let monthlyPay = null;
  if (withPay) {
    const rate = rateOn(on, (rates ?? []).map((r) => ({ dailyRate: r.daily_rate, effectiveDate: r.effective_date })));
    if (!rate) return new Response("No daily rate applies on the print date, so the certificate can't show pay. Add one on the employee's page.", { status: 409 });
    monthlyPay = monthlySalary(rate.dailyRate);
  }
  // The generated types call the letterhead's fields strings, but each can be null.
  const l = letterhead as { [K in keyof NonNullable<typeof letterhead>]: string | null } | null;
  return { e: { ...e, hire_date: hireDate }, personal, l, monthlyPay };
}
