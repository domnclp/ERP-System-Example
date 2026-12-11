import { renderToBuffer } from "@react-pdf/renderer";
import { toCsv } from "@/lib/csv";
import { getCurrentAdmin } from "@/lib/auth";
import { MONTHS, formatDate } from "@/lib/dates";
import { CertificateDocument, RemittanceDocument } from "@/lib/pdf/reports";
import { csvResponse, loadReportHeader, pdfResponse } from "../../../exports";
import { isId } from "@/lib/forms";
import { GOVERNMENT_LOAN_KINDS } from "@/lib/government-loans";
import { loadFinalPayRecords } from "../../../payslips";
import { loadCertificates, loadRemittances } from "../../report-data";

const AGENCY = {
  sss: { name: "SSS", id: "sss_no", idLabel: "SSS no.", employerNoLabel: "SSS employer no." },
  philhealth: { name: "PhilHealth", id: "philhealth_no", idLabel: "PhilHealth no.", employerNoLabel: "PhilHealth employer no." },
  pagibig: { name: "Pag-IBIG", id: "pagibig_no", idLabel: "Pag-IBIG MID", employerNoLabel: "Pag-IBIG employer ID" },
} as const;

const failed = () => new Response("Couldn't load the report. Try again.", { status: 503 });
// Last, first and middle name, the order the agencies and BIR list names in.
const fullName = (e: { last_name: string; first_name: string; middle_name: string | null }) =>
  `${e.last_name}, ${e.first_name}${e.middle_name ? ` ${e.middle_name}` : ""}`;

// Report downloads (PAY-10): each agency's monthly list and the year's BIR
// Certificate of Compensation (BIR 2316) figures, as CSV or PDF. Needs Payroll Export.
export async function GET(req: Request, ctx: RouteContext<"/payroll/reports/export/[file]">) {
  const { file } = await ctx.params;
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "export")) return new Response("Exporting payroll needs the Payroll Export permission.", { status: 403 });

  const query = new URL(req.url).searchParams;
  const year = Number(query.get("year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return new Response("Choose a year.", { status: 400 });
  const [base, ext] = file.split(".");
  if (ext !== "csv" && ext !== "pdf") return new Response("Not found", { status: 404 });

  if (base in AGENCY) {
    const month = Number(query.get("month"));
    if (!Number.isInteger(month) || month < 1 || month > 12) return new Response("Choose a month.", { status: 400 });
    const key = base as keyof typeof AGENCY;
    const a = AGENCY[key];
    const report = await loadRemittances(year, month).catch(() => null);
    if (!report) return failed();
    const { rows } = report;
    const name = `${key}-${year}-${String(month).padStart(2, "0")}.${ext}`;

    if (ext === "pdf") {
      const loaded = await loadReportHeader();
      if (!loaded) return failed();
      const doc = RemittanceDocument({
        agency: { ...a, ec: key === "sss" },
        month: `${MONTHS[month - 1]} ${year}`,
        employerNo: loaded.employerNo[key],
        header: loaded.header,
        lines: rows.map((r) => ({
          no: r.employee.employee_no,
          name: fullName(r.employee),
          idNo: r.employee[a.id],
          gross: r.gross,
          ...r.sent[key],
        })),
        loans: rows.flatMap((r) =>
          r.loans
            .filter((l) => GOVERNMENT_LOAN_KINDS[l.kind].agency === key)
            .map((l) => ({ no: r.employee.employee_no, name: fullName(r.employee), idNo: r.employee[a.id], loan: GOVERNMENT_LOAN_KINDS[l.kind].label, taken: l.taken, notTaken: l.notTaken })),
        ),
      });
      return pdfResponse(await renderToBuffer(doc), name);
    }

    // Fields given explicitly so a month with nothing approved still downloads a header row, not a 0-byte file.
    const fields = ["Employee no.", "Last name", "First name", "Middle name", `${a.name} number`, "Gross pay", "Employee share", "Paid by employer", "Employer share", ...(key === "sss" ? ["EC"] : []), "Total"];
    const csv = toCsv({
      fields,
      data: rows.map((r) => ({
        "Employee no.": r.employee.employee_no,
        "Last name": r.employee.last_name,
        "First name": r.employee.first_name,
        "Middle name": r.employee.middle_name ?? "",
        [`${a.name} number`]: r.employee[a.id] ?? "",
        "Gross pay": r.gross.toFixed(2),
        "Employee share": r.sent[key].employee.toFixed(2),
        "Paid by employer": r.sent[key].paidByEmployer.toFixed(2),
        "Employer share": r.sent[key].employer.toFixed(2),
        ...(key === "sss" ? { EC: r.sent.sss.ec.toFixed(2) } : {}),
        Total: r.sent[key].total.toFixed(2),
      })),
    });
    return csvResponse(csv, name);
  }

  if (base === "bir-2316") {
    const report = await loadCertificates(year).catch(() => null);
    if (!report) return failed();
    // ?employee=<id>: a leaver's own worksheet, dated on their final pay day that year (PAY-26).
    const employee = query.get("employee");
    if (employee !== null && (!isId(employee) || ext !== "pdf")) return new Response("Not found", { status: 404 });
    const rows = employee ? report.rows.filter((r) => r.employee.id === employee) : report.rows;
    const finalPay = employee
      ? ((await loadFinalPayRecords()).paid.get(employee) ?? [])
          .flatMap((f) => (f.period?.payMonth.startsWith(`${year}-`) ? [f.period] : []))
          .sort((a, b) => a.payDay.localeCompare(b.payDay))
          .at(-1)
      : null;
    if (employee && (!rows.length || !finalPay)) return new Response("No approved final pay for this employee that year.", { status: 404 });

    if (ext === "pdf") {
      const loaded = await loadReportHeader();
      if (!loaded) return failed();
      const doc = CertificateDocument({
        year,
        dated: finalPay ? formatDate(finalPay.payDay) : null,
        header: loaded.header,
        pages: rows.map((r) => ({
          ...r,
          no: r.employee.employee_no,
          name: fullName(r.employee),
          tin: r.employee.tin,
          address: r.employee.home_address,
          birthDate: r.employee.birth_date ? formatDate(r.employee.birth_date) : null,
        })),
      });
      return pdfResponse(await renderToBuffer(doc), employee ? `bir-2316-${year}-${rows[0].employee.employee_no}.pdf` : `bir-2316-${year}.pdf`);
    }

    const fields = ["Employee no.", "Last name", "First name", "Middle name", "TIN", "Statutory minimum wage per day", "Statutory minimum wage per month", "Pay earned", "Adjustments", "13th-month pay", "Non-taxable 13th month and benefits", "MWE statutory minimum wage", "MWE holiday pay", "MWE overtime pay", "MWE night shift differential", "SSS, PhilHealth, Pag-IBIG", "Taxable compensation", "Tax withheld", "Previous employer taxable compensation", "Previous employer tax withheld"];
    const csv = toCsv({
      fields,
      data: rows.map((r) => ({
        "Employee no.": r.employee.employee_no,
        "Last name": r.employee.last_name,
        "First name": r.employee.first_name,
        "Middle name": r.employee.middle_name ?? "",
        TIN: r.employee.tin ?? "",
        "Statutory minimum wage per day": r.statutoryMinimumWage?.perDay.toFixed(2) ?? "",
        "Statutory minimum wage per month": r.statutoryMinimumWage?.perMonth.toFixed(2) ?? "",
        "Pay earned": r.gross.toFixed(2),
        Adjustments: r.adjustments.toFixed(2),
        "13th-month pay": r.thirteenth.toFixed(2),
        "Non-taxable 13th month and benefits": r.nonTaxableThirteenth.toFixed(2),
        "MWE statutory minimum wage": r.exempt.minimumWage.toFixed(2),
        "MWE holiday pay": r.exempt.holiday.toFixed(2),
        "MWE overtime pay": r.exempt.overtime.toFixed(2),
        "MWE night shift differential": r.exempt.nightDifferential.toFixed(2),
        "SSS, PhilHealth, Pag-IBIG": r.contributions.toFixed(2),
        "Taxable compensation": r.taxable.toFixed(2),
        "Tax withheld": r.withheld.toFixed(2),
        "Previous employer taxable compensation": r.previousTaxable.toFixed(2),
        "Previous employer tax withheld": r.previousWithheld.toFixed(2),
      })),
    });
    return csvResponse(csv, `bir-2316-${year}.csv`);
  }

  return new Response("Not found", { status: 404 });
}
