import { renderToBuffer } from "@react-pdf/renderer";
import { eprsCsv, plainAgencyCsv } from "@/lib/agency-files";
import { fullName } from "@/lib/names";
import { toCsv } from "@/lib/csv";
import { getCurrentAdmin } from "@/lib/auth";
import { MONTHS, formatDate } from "@/lib/dates";
import { CertificateDocument, RemittanceDocument } from "@/lib/pdf/reports";
import { csvResponse, loadReportHeader, logDownload, pdfResponse } from "../../../exports";
import { GOVERNMENT_LOAN_KINDS } from "@/lib/government-loans";
import { FORMS, fillForm } from "@/lib/pdf/form-filler";
import { MSRF_TEXT_SIZE, msrfPlacements, onMsrf } from "@/lib/msrf-form";
import { r3Placements } from "@/lib/r3-form";
import { rf1Placements } from "@/lib/rf1-form";
import { STLRF_TEXT_SIZE, stlrfPlacements } from "@/lib/stlrf-form";
import { withholdingReturnPlacements } from "@/lib/withholding-return-form";
import { selectAll } from "@/lib/select-all";
import { createClient } from "@/lib/supabase/server";
import { loadCertificates, loadRecordedRemittances, loadRemittances, loadWithholdingReturn } from "../../report-data";

const AGENCY = {
  sss: { name: "SSS", id: "sss_no", idLabel: "SSS no.", employerNoLabel: "SSS employer no." },
  philhealth: { name: "PhilHealth", id: "philhealth_no", idLabel: "PhilHealth no.", employerNoLabel: "PhilHealth employer no." },
  pagibig: { name: "Pag-IBIG", id: "pagibig_no", idLabel: "Pag-IBIG MID", employerNoLabel: "Pag-IBIG employer ID" },
} as const;

const failed = () => new Response("Couldn't load the report. Try again.", { status: 503 });
// Last, first and middle name, the order the agencies and BIR list names in.

// Report downloads (PAY-10): each agency's monthly list, SSS's R-3, PhilHealth's RF-1,
// Pag-IBIG's MSRF and STLRF, the month's BIR 1601-C figures and form, and the year's BIR Certificate of
// Compensation (BIR 2316) figures, as CSV or PDF. Needs Payroll Export.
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

  // PhilHealth's own RF-1 for the month (PAY-21), once its second cutoff is
  // approved, logged as PhilHealth's download. The recorded remittance fills
  // the payment details.
  if (base === "philhealth-rf1" && ext === "pdf") {
    const month = Number(query.get("month"));
    if (!Number.isInteger(month) || month < 1 || month > 12) return new Response("Choose a month.", { status: 400 });
    const mm = String(month).padStart(2, "0");
    const supabase = await createClient();
    const [report, recorded, { data: employer, error }, { data: signers, error: signerError }, details] = await Promise.all([
      loadRemittances(year, month).catch(() => null),
      loadRecordedRemittances(year, month).catch(() => null),
      supabase.from("employer").select("registered_name, business_name, tin, address, zip_code, phone_numbers, email, philhealth_no, certificate_signer_name, certificate_signer_title").maybeSingle(),
      supabase.rpc("payslip_signatories"),
      // Sex, for employees with no PIN; RLS shows it only with Employees View.
      selectAll((from, to) => supabase.from("employee_personal_details").select("employee_id, sex").order("employee_id").range(from, to)).catch(() => null),
    ]);
    if (!report || !recorded || recorded.failed || error || signerError || !details || details.error) return failed();
    if (!recorded.secondCutoffApproved) return new Response(`Approve ${MONTHS[month - 1]}'s second cutoff first.`, { status: 409 });
    if (!report.rows.some((r) => r.covered)) return new Response(`No PhilHealth remittance for ${MONTHS[month - 1]} ${year}.`, { status: 404 });
    const paid = recorded.recorded.philhealth;
    const pages = rf1Placements({
      month: `${year}-${mm}-01`,
      rows: report.rows.map((r) => ({ ...r, sex: details.data.find((d) => d.employee_id === r.employee.id)?.sex ?? null })),
      employer: {
        philhealthNo: employer?.philhealth_no ?? null,
        tin: employer?.tin ?? null,
        name: employer?.registered_name?.trim() || employer?.business_name?.trim() || null,
        address: employer?.address ?? null,
        zipCode: employer?.zip_code ?? null,
        phone: employer?.phone_numbers ?? null,
        email: employer?.email ?? null,
      },
      preparedBy: (signers ?? []).find((x) => x.role_name === "prepared_by")?.display_name ?? null,
      signer: { name: employer?.certificate_signer_name ?? null, title: employer?.certificate_signer_title ?? null },
      remitted: paid ? { paidOn: paid.paidOn, referenceNo: paid.referenceNo } : null,
    });
    const bytes = await fillForm(FORMS.rf1, pages, `PhilHealth RF-1 ${MONTHS[month - 1]} ${year}`);
    await logDownload("philhealth", `${year}-${mm}-01`);
    return pdfResponse(bytes, `philhealth-rf1-${year}-${mm}.pdf`);
  }

  // SSS's own R-3 for the quarter ending this month (PAY-21): March, June,
  // September or December, once its second cutoff is approved, logged as SSS's
  // download for the month. Each month's recorded remittance fills its payment details.
  if (base === "sss-r3" && ext === "pdf") {
    const month = Number(query.get("month"));
    if (!Number.isInteger(month) || month < 3 || month > 12 || month % 3 !== 0) return new Response("Choose March, June, September or December.", { status: 400 });
    const mm = String(month).padStart(2, "0");
    const quarter = [month - 2, month - 1, month];
    const supabase = await createClient();
    const [reports, recorded, { data: employer, error }, { data: open, error: openError }] = await Promise.all([
      Promise.all(quarter.map((m) => loadRemittances(year, m))).catch(() => null),
      Promise.all(quarter.map((m) => loadRecordedRemittances(year, m))).catch(() => null),
      supabase.from("employer").select("registered_name, business_name, address, zip_code, phone_numbers, sss_no, certificate_signer_name, certificate_signer_title").maybeSingle(),
      // The quarter's earlier months: a cutoff not yet approved would leave its figures off.
      supabase.from("cutoffs").select("pay_month").is("archived_at", null).in("pay_month", quarter.slice(0, 2).map((m) => `${year}-${String(m).padStart(2, "0")}-01`)).not("status", "in", "(approved,locked)").order("pay_month").limit(1),
    ]);
    if (!reports || !recorded || recorded.some((r) => r.failed) || error || openError) return failed();
    if (!recorded[2]!.secondCutoffApproved) return new Response(`Approve ${MONTHS[month - 1]}'s second cutoff first.`, { status: 409 });
    if (open.length) return new Response(`Approve ${MONTHS[Number(open[0]!.pay_month.slice(5, 7)) - 1]}'s cutoffs first.`, { status: 409 });
    const quarterLabel = `quarter ending ${MONTHS[month - 1]} ${year}`;
    if (!reports.some((r) => r.rows.some((row) => !row.sent.sss.total.isZero()))) return new Response(`No SSS remittance for the ${quarterLabel}.`, { status: 404 });
    const pages = r3Placements({
      quarterEnd: `${year}-${mm}-01`,
      months: reports.map((r, i) => {
        const paid = recorded[i]!.recorded.sss;
        return { rows: r.rows, remitted: paid ? { paidOn: paid.paidOn, referenceNo: paid.referenceNo } : null };
      }),
      employer: {
        sssNo: employer?.sss_no ?? null,
        name: employer?.registered_name?.trim() || employer?.business_name?.trim() || null,
        address: employer?.address ?? null,
        zipCode: employer?.zip_code ?? null,
        phone: employer?.phone_numbers ?? null,
      },
      signer: { name: employer?.certificate_signer_name ?? null, title: employer?.certificate_signer_title ?? null },
    });
    const bytes = await fillForm(FORMS.r3, pages, `SSS R-3 ${quarterLabel}`);
    await logDownload("sss", `${year}-${mm}-01`);
    return pdfResponse(bytes, `sss-r3-${year}-${mm}.pdf`);
  }

  // Pag-IBIG's own MSRF for the month (PAY-21), once its second cutoff is
  // approved, logged as Pag-IBIG's download. It has no payment details.
  if (base === "pagibig-msrf" && ext === "pdf") {
    const month = Number(query.get("month"));
    if (!Number.isInteger(month) || month < 1 || month > 12) return new Response("Choose a month.", { status: 400 });
    const mm = String(month).padStart(2, "0");
    const supabase = await createClient();
    const [report, recorded, { data: employer, error }] = await Promise.all([
      loadRemittances(year, month).catch(() => null),
      loadRecordedRemittances(year, month).catch(() => null),
      supabase.from("employer").select("registered_name, business_name, address, zip_code, phone_numbers, email, pagibig_no").maybeSingle(),
    ]);
    if (!report || !recorded || recorded.failed || error) return failed();
    if (!recorded.secondCutoffApproved) return new Response(`Approve ${MONTHS[month - 1]}'s second cutoff first.`, { status: 409 });
    if (!report.rows.some(onMsrf)) return new Response(`No Pag-IBIG remittance for ${MONTHS[month - 1]} ${year}.`, { status: 404 });
    const pages = msrfPlacements({
      month: `${year}-${mm}-01`,
      rows: report.rows,
      employer: {
        pagibigNo: employer?.pagibig_no ?? null,
        name: employer?.registered_name?.trim() || employer?.business_name?.trim() || null,
        address: employer?.address ?? null,
        zipCode: employer?.zip_code ?? null,
        phone: employer?.phone_numbers ?? null,
        email: employer?.email ?? null,
      },
    });
    const bytes = await fillForm(FORMS.msrf, pages, `Pag-IBIG MSRF ${MONTHS[month - 1]} ${year}`, { size: MSRF_TEXT_SIZE });
    await logDownload("pagibig", `${year}-${mm}-01`);
    return pdfResponse(bytes, `pagibig-msrf-${year}-${mm}.pdf`);
  }

  // Pag-IBIG's own STLRF for the month (PAY-21): its loan payments taken from
  // pay, one set of pages per loan kind. Once the month's second cutoff is
  // approved, logged as Pag-IBIG's download.
  if (base === "pagibig-stlrf" && ext === "pdf") {
    const month = Number(query.get("month"));
    if (!Number.isInteger(month) || month < 1 || month > 12) return new Response("Choose a month.", { status: 400 });
    const mm = String(month).padStart(2, "0");
    const supabase = await createClient();
    const [report, recorded, { data: employer, error }, numbers] = await Promise.all([
      loadRemittances(year, month).catch(() => null),
      loadRecordedRemittances(year, month).catch(() => null),
      supabase.from("employer").select("registered_name, business_name, address, zip_code, phone_numbers, email, pagibig_no").maybeSingle(),
      // The loans' application numbers (PAY-4); archived loans keep theirs.
      selectAll((from, to) => supabase.from("government_loans").select("id, application_no").not("application_no", "is", null).order("id").range(from, to)).catch(() => null),
    ]);
    if (!report || !recorded || recorded.failed || error || !numbers || numbers.error) return failed();
    if (!recorded.secondCutoffApproved) return new Response(`Approve ${MONTHS[month - 1]}'s second cutoff first.`, { status: 409 });
    const applicationNo = new Map(numbers.data.map((l) => [l.id, l.application_no]));
    const pages = stlrfPlacements({
      rows: report.rows.map((r) => ({ employee: r.employee, loans: r.loanPayments.map((l) => ({ ...l, applicationNo: applicationNo.get(l.id) ?? null })) })),
      employer: {
        pagibigNo: employer?.pagibig_no ?? null,
        name: employer?.registered_name?.trim() || employer?.business_name?.trim() || null,
        address: employer?.address ?? null,
        zipCode: employer?.zip_code ?? null,
        phone: employer?.phone_numbers ?? null,
        email: employer?.email ?? null,
      },
    });
    if (!pages.length) return new Response(`No Pag-IBIG loan payments for ${MONTHS[month - 1]} ${year}.`, { status: 404 });
    const bytes = await fillForm(FORMS.stlrf, pages, `Pag-IBIG STLRF ${MONTHS[month - 1]} ${year}`, { size: STLRF_TEXT_SIZE });
    await logDownload("pagibig", `${year}-${mm}-01`);
    return pdfResponse(bytes, `pagibig-stlrf-${year}-${mm}.pdf`);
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

  // BIR's own 1601-C for the month (PAY-21), both pages, once its second cutoff
  // is approved, logged as the 1601-C's download. Part II is the tab's items unchanged.
  if (base === "bir-1601c" && ext === "pdf") {
    const month = Number(query.get("month"));
    if (!Number.isInteger(month) || month < 1 || month > 12) return new Response("Choose a month.", { status: 400 });
    const mm = String(month).padStart(2, "0");
    const supabase = await createClient();
    const [report, recorded, { data: employer, error }] = await Promise.all([
      loadWithholdingReturn(year, month).catch(() => null),
      loadRecordedRemittances(year, month).catch(() => null),
      supabase.from("employer").select("registered_name, business_name, tin, rdo_code, address, zip_code, phone_numbers, email, certificate_signer_name, certificate_signer_title").maybeSingle(),
    ]);
    if (!report || !recorded || recorded.failed || error) return failed();
    if (!recorded.secondCutoffApproved) return new Response(`Approve ${MONTHS[month - 1]}'s second cutoff first.`, { status: 409 });
    const pages = withholdingReturnPlacements({
      month: `${year}-${mm}-01`,
      items: report.items,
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
    const bytes = await fillForm(FORMS.bir1601c, pages, `BIR 1601-C ${MONTHS[month - 1]} ${year}`, { formPages: [0, 1] });
    await logDownload("bir_1601c", `${year}-${mm}-01`);
    return pdfResponse(bytes, `bir-1601c-${year}-${mm}.pdf`);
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
