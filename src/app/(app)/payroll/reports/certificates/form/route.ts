import { getCurrentAdmin } from "@/lib/auth";
import { fullName } from "@/lib/names";
import { certificatePlacements } from "@/lib/certificate-form";
import { isId } from "@/lib/forms";
import { fillCertificateForms } from "@/lib/pdf/bir-2316";
import { selectAll } from "@/lib/select-all";
import { createClient } from "@/lib/supabase/server";
import { logDownload, pdfResponse } from "../../../exports";
import { loadFinalPayRecords } from "../../../payslips";
import { loadCertificates } from "../../report-data";

const failed = () => new Response("Couldn't load the certificates. Try again.", { status: 503 });

// The year's Certificates of Compensation (BIR 2316) on BIR's own form, one
// page per employee by last name (PAY-21). ?employee=<id> is one employee's
// own; a leaver's is dated on their final pay day that year (PAY-26).
// Needs Payroll Export; only the year's file is logged.
export async function GET(req: Request) {
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "export")) return new Response("Exporting payroll needs the Payroll Export permission.", { status: 403 });
  const query = new URL(req.url).searchParams;
  const year = Number(query.get("year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return new Response("Choose a year.", { status: 400 });
  const employee = query.get("employee");
  if (employee !== null && !isId(employee)) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const [report, { data: employer, error }, finalPays] = await Promise.all([
    loadCertificates(year).catch(() => null),
    supabase.from("employer").select("registered_name, business_name, tin, address, zip_code, certificate_signer_name, certificate_signer_title").maybeSingle(),
    employee ? loadFinalPayRecords().catch(() => null) : null,
  ]);
  if (!report || error || (employee && !finalPays)) return failed();
  // loadCertificates sorts by last name, then first name.
  const rows = employee ? report.rows.filter((r) => r.employee.id === employee) : report.rows;
  if (!rows.length) return new Response(employee ? `No approved payslips for this employee in ${year}.` : `No approved payslips in ${year}.`, { status: 404 });
  const { data: details, error: detailsError } = await selectAll((from, to) => supabase.from("employees").select("id, hire_date, contact_number, ...employee_private(zip_code, rdo_code)").order("id").range(from, to));
  if (detailsError) return failed();
  const dated = employee
    ? ((finalPays!.paid.get(employee) ?? []).flatMap((f) => (f.period?.payMonth.startsWith(`${year}-`) ? [f.period.payDay] : [])).sort().at(-1) ?? null)
    : null;

  const pages = rows.map((r) => {
    const e = r.employee;
    const more = details.find((x) => x.id === e.id);
    return certificatePlacements({
      year,
      page: {
        ...r,
        no: e.employee_no,
        // Last, first and middle name, the order BIR lists names in.
        name: fullName(e),
        tin: e.tin,
        address: e.home_address,
        birthDate: e.birth_date,
      },
      hireDate: more?.hire_date ?? null,
      separatedOn: e.separated_on,
      contactNumber: more?.contact_number ?? null,
      rdoCode: more?.rdo_code ?? null,
      zipCode: more?.zip_code ?? null,
      employer: {
        name: employer?.registered_name?.trim() || employer?.business_name?.trim() || null,
        tin: employer?.tin ?? null,
        address: employer?.address ?? null,
        zipCode: employer?.zip_code ?? null,
      },
      signer: { name: employer?.certificate_signer_name ?? null, title: employer?.certificate_signer_title ?? null },
      dated,
    });
  });
  if (!employee) await logDownload("bir_2316", `${year}-01-01`);
  const name = employee ? `bir-2316-form-${year}-${rows[0]!.employee.employee_no}.pdf` : `bir-2316-forms-${year}.pdf`;
  return pdfResponse(await fillCertificateForms(pages, `BIR Form 2316 ${year}`), name);
}
