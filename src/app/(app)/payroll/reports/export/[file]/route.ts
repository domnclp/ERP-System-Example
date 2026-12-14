import { renderToBuffer } from "@react-pdf/renderer";
import { eprsCsv, plainAgencyCsv } from "@/lib/agency-files";
import { toCsv } from "@/lib/csv";
import { getCurrentAdmin } from "@/lib/auth";
import { MONTHS, formatDate } from "@/lib/dates";
import { CertificateDocument, RemittanceDocument } from "@/lib/pdf/reports";
import { csvResponse, loadReportHeader, logDownload, pdfResponse } from "../../../exports";
import { GOVERNMENT_LOAN_KINDS } from "@/lib/government-loans";
import { loadCertificates, loadRemittances, loadWithholdingReturn } from "../../report-data";

const AGENCY = {
  sss: { name: "SSS", id: "sss_no", idLabel: "SSS no.", employerNoLabel: "SSS employer no." },
  philhealth: { name: "PhilHealth", id: "philhealth_no", idLabel: "PhilHealth no.", employerNoLabel: "PhilHealth employer no." },
  pagibig: { name: "Pag-IBIG", id: "pagibig_no", idLabel: "Pag-IBIG MID", employerNoLabel: "Pag-IBIG employer ID" },
} as const;

const failed = () => new Response("Couldn't load the report. Try again.", { status: 503 });
// Last, first and middle name, the order the agencies and BIR list names in.
const fullName = (e: { last_name: string; first_name: string; middle_name: string | null }) =>
  `${e.last_name}, ${e.first_name}${e.middle_name ? ` ${e.middle_name}` : ""}`;

// Report downloads (PAY-10): each agency's monthly list, the month's BIR 1601-C
// figures and the year's BIR Certificate of Compensation (BIR 2316) figures, as
// CSV or PDF. Needs Payroll Export.
export async function GET(req: Request, ctx: RouteContext<"/payroll/reports/export/[file]">) {
  const { file } = await ctx.params;
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "export")) return new Response("Exporting payroll needs the Payroll Export permission.", { status: 403 });

  const query = new URL(req.url).searchParams;
  const year = Number(query.get("year"));
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return new Response("Choose a year.", { status: 400 });
  const [base, ext] = file.split(".");
  if (ext !== "csv" && ext !== "pdf") return new Response("Not found", { status: 404 });

  // <agency>-upload.csv: the month's agency upload file (PAY-22), logged as that agency's download.
  const upload = base.endsWith("-upload");
  const agencyKey = base.replace(/-upload$/, "");
  if (Object.hasOwn(AGENCY, agencyKey) && (!upload || ext === "csv")) {
    const month = Number(query.get("month"));
    if (!Number.isInteger(month) || month < 1 || month > 12) return new Response("Choose a month.", { status: 400 });
    const key = agencyKey as keyof typeof AGENCY;
    const a = AGENCY[key];
    const report = await loadRemittances(year, month).catch(() => null);
    if (!report) return failed();
    const { rows } = report;
    const name = `${key}-${year}-${String(month).padStart(2, "0")}.${ext}`;
    const monthIso = `${year}-${String(month).padStart(2, "0")}-01`;
    await logDownload(key, monthIso);

    if (upload) {
      const file = `${key}-upload-${year}-${String(month).padStart(2, "0")}-unconfirmed.csv`;
      return key === "philhealth" ? csvResponse(eprsCsv(monthIso, rows), file, false) : csvResponse(plainAgencyCsv(key, monthIso, rows), file);
    }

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
    const fields = ["Employee no.", "Last name", "First name", "Middle name", `${a.name} number`, "Gross pay", "Employee share", "Employer share", ...(key === "sss" ? ["EC"] : []), "Covered by employer", "Total"];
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
        "Covered by employer": r.sent[key].coveredByEmployer.toFixed(2),
        "Employer share": r.sent[key].employer.toFixed(2),
        ...(key === "sss" ? { EC: r.sent.sss.ec.toFixed(2) } : {}),
        Total: r.sent[key].total.toFixed(2),
      })),
    });
    return csvResponse(csv, name);
  }

  // The month's Monthly withholding return (BIR 1601-C), items 14 to 36 as on its page (PAY-21).
  if (base === "bir-1601c" && ext === "csv") {
    const month = Number(query.get("month"));
    if (!Number.isInteger(month) || month < 1 || month > 12) return new Response("Choose a month.", { status: 400 });
    const report = await loadWithholdingReturn(year, month).catch(() => null);
    if (!report) return failed();
    const mm = String(month).padStart(2, "0");
    await logDownload("bir_1601c", `${year}-${mm}-01`);
    const csv = toCsv({
      fields: ["Item", "Line on the form", "Amount", "Note"],
      data: report.items.map((i) => ({ Item: i.no, "Line on the form": i.label, Amount: i.amount.toFixed(2), Note: i.fillIn ? "The accountant fills this in." : "" })),
    });
    return csvResponse(csv, `bir-1601c-${year}-${mm}.csv`);
  }

  if (base === "bir-2316") {
    const report = await loadCertificates(year).catch(() => null);
    if (!report) return failed();
    // The worksheets check the figures; only the BIR 2316 forms count as the year's download (certificates/form).
    const { rows } = report;

    if (ext === "pdf") {
      const loaded = await loadReportHeader();
      if (!loaded) return failed();
      const doc = CertificateDocument({
        year,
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
      return pdfResponse(await renderToBuffer(doc), `bir-2316-${year}.pdf`);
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
