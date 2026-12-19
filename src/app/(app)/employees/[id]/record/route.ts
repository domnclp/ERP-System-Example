import { renderToBuffer } from "@react-pdf/renderer";
import Decimal from "decimal.js";
import { lastName } from "@/lib/names";
import { getCurrentAdmin } from "@/lib/auth";
import { noEntriesSentence, payslipYears, type RecordPayslipLine } from "@/lib/employee-record";
import { formatDate, formatMonthYear, formatPeriod, formatStamp, formatStampDate, todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { GOVERNMENT_LOAN_KINDS } from "@/lib/government-loans";
import { ADJUSTMENT_KIND_LABEL, CIVIL_STATUS_LABEL, EMPLOYEE_STATUS_LABEL, EMPLOYMENT_TYPE_LABEL, SEPARATION_REASON_LABEL, SEX_LABEL, certificateNumber } from "@/lib/labels";
import { amount } from "@/lib/pdf/documents";
import { EmployeeRecordDocument, type EmployeeRecordDoc, type RecordTable } from "@/lib/pdf/reports";
import { createClient } from "@/lib/supabase/server";
import { loadCertificatePrints, loadGovernmentLoans, loadPersonalDetails, loadRates } from "../../data";
import { logDownload, pdfResponse } from "../../../payroll/exports";
import { loadSavedPayslips } from "../../../payroll/payslips";
import { loadCashAdvanceHistory, loadLeave } from "../../../payroll/yearly-data";

const dash = (v: string | null | undefined) => v || "—";
const count = (n: number) => (n ? n.toLocaleString("en-US") : "—");
const d = (v: Decimal.Value) => (new Decimal(v).isZero() ? "—" : amount(new Decimal(v)));

// A copy of one employee's record (REC-9; RA 10173 Sec. 16(c), Sec. 18), in English.
// Needs Employees View and Payroll View. Each print is recorded as a download (REC-3).
export async function GET(_req: Request, ctx: RouteContext<"/employees/[id]/record">) {
  const me = await getCurrentAdmin();
  if (!me.can("employees", "view") || !me.can("payroll", "view")) {
    return new Response("Printing a copy of an employee's record needs the Employees View and Payroll View permissions.", { status: 403 });
  }
  const { id } = await ctx.params;
  if (!isId(id)) return new Response("Not found", { status: 404 });

  const today = todayInManila();
  const seesMaternity = me.can("payroll", "approve");
  const supabase = await createClient();
  const loaded = await Promise.all([
    supabase
      .from("employees")
      .select("employee_no, first_name, middle_name, last_name, name_extension, ...job_designations(job:name), ...employee_private(birth_date, home_address, sss_no, philhealth_no, pagibig_no, tin), contact_number, hire_date, status, separation_reason, separated_on, employment_type, departments(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("employee_personal_details").select("sex, civil_status, solo_parent, solo_parent_id_no, solo_parent_id_expires").eq("employee_id", id).maybeSingle(),
    supabase.rpc("employer_letterhead").maybeSingle(),
    supabase.from("adjustments").select("kind, reason, amount, cutoff:cutoffs!adjustments_cutoff_id_fkey(period_start, period_end)").eq("employee_id", id).is("archived_at", null).order("created_at"),
    supabase.from("previous_employer_pay").select("year, taxable_pay, tax_withheld").eq("employee_id", id).is("archived_at", null).order("year"),
    loadRates(),
    loadCertificatePrints(id),
    loadCashAdvanceHistory({ id }),
    loadGovernmentLoans(id),
    // Every saved payslip of theirs.
    loadSavedPayslips("0001-01-01", "9999-12-31", id),
    seesMaternity ? loadPersonalDetails(id) : null,
  ]).catch(() => null);
  if (!loaded) return new Response("Couldn't load the employee's record. Try again.", { status: 503 });
  const [{ data: e }, { data: personal, error: e1 }, { data: letterhead, error: e2 }, { data: adjustments, error: e3 }, { data: previous, error: e4 }, rates, prints, bale, loans, payslips, maternity] = loaded;
  if (!e) return new Response("Not found", { status: 404 });
  if (e1 || e2 || e3 || e4) return new Response("Couldn't load the employee's record. Try again.", { status: 503 });

  // Leave allowances for each year they were paid in, and this year.
  const years = [...new Set([...payslips.map((p) => Number(p.payMonth.slice(0, 4))), Number(today.slice(0, 4))])].sort();
  const leave = await Promise.all(years.map((y) => loadLeave(id, y)));

  const name = [e.first_name, e.middle_name, lastName(e)].filter(Boolean).join(" ");
  const details: EmployeeRecordDoc["details"] = [
    {
      title: "Employment",
      facts: [
        ["Employee no.", e.employee_no],
        ["Department", dash(e.departments?.name)],
        ["Job designation", dash(e.job)],
        ["Employment type", EMPLOYMENT_TYPE_LABEL[e.employment_type]],
        ["Status", EMPLOYEE_STATUS_LABEL[e.status]],
        ["Hire date", e.hire_date ? formatDate(e.hire_date) : "—"],
        ...(e.status === "separated"
          ? ([["Last day of work", e.separated_on ? formatDate(e.separated_on) : "—"], ["Reason", e.separation_reason ? SEPARATION_REASON_LABEL[e.separation_reason] : "—"]] as [string, string][])
          : []),
      ],
    },
    {
      title: "Personal details",
      facts: [
        ["Birthday", e.birth_date ? formatDate(e.birth_date) : "—"],
        ["Sex", personal?.sex ? SEX_LABEL[personal.sex] : "—"],
        ["Civil status", personal?.civil_status ? CIVIL_STATUS_LABEL[personal.civil_status] : "—"],
        ["Solo parent", personal?.solo_parent ? `Yes · ID ${dash(personal.solo_parent_id_no)}${personal.solo_parent_id_expires ? `, expires ${formatDate(personal.solo_parent_id_expires)}` : ""}` : "No"],
        ["Contact number", dash(e.contact_number)],
        ["Home address", dash(e.home_address)],
      ],
    },
    {
      // REC-3: downloads and PDFs carry the full number. A missing one is a dash here,
      // because the copy goes to the employee.
      title: "Government numbers",
      facts: [
        ["SSS no.", dash(e.sss_no)],
        ["PhilHealth no.", dash(e.philhealth_no)],
        ["Pag-IBIG no.", dash(e.pagibig_no)],
        ["TIN", dash(e.tin)],
      ],
    },
  ];

  const dailyRates: RecordTable = {
    title: "Daily rates",
    cols: [{ label: "Effective", w: 60 }, { label: "Daily rate", w: 40, right: true }],
    rows: (rates.get(id) ?? []).map((r) => [formatDate(r.effectiveDate), d(r.dailyRate)]),
  };
  // One year is named in the heading; more get a Year column.
  const oneYear = years.length === 1;
  const leaveAllowances: RecordTable = {
    title: oneYear ? `Leave allowances, ${years[0]}` : "Leave allowances",
    cols: [
      ...(oneYear ? [] : [{ label: "Year", w: 14 }]),
      { label: "Kind", w: oneYear ? 49 : 41 },
      { label: "Allowed", w: oneYear ? 18 : 17, right: true },
      { label: "Used", w: oneYear ? 16 : 14, right: true },
      { label: "Left", w: oneYear ? 17 : 14, right: true },
    ],
    rows: leave.flatMap((l, i) =>
      ([["Service incentive leave", l.annual], ["Sick leave", l.sick]] as const).map(([kind, k]) => [...(oneYear ? [] : [String(years[i])]), kind, String(k.allowed), String(k.used), String(k.left)]),
    ),
  };

  const tables: RecordTable[] = [
    ...(maternity
      ? [
          {
            title: "Maternity leave",
            cols: [{ label: "Starts", w: 19 }, { label: "Days", w: 10, right: true }, { label: "Filed on", w: 22, indent: true }, { label: "Paid on cutoff", w: 29 }, { label: "SSS benefit", w: 20, right: true }],
            rows: maternity.maternity.filter((m) => !m.archived_at).map((m) => [formatDate(m.starts_on), String(m.days), m.filed_on ? formatDate(m.filed_on) : "—", m.paid_cutoff ? formatPeriod(m.paid_cutoff.period_start, m.paid_cutoff.period_end) : "—", m.sss_benefit === null ? "—" : d(m.sss_benefit)]),
          },
          {
            title: "Deliveries",
            cols: [{ label: "Delivered on", w: 26 }, { label: "Note", w: 74 }],
            rows: maternity.deliveries.filter((x) => !x.archived_at).map((x) => [formatDate(x.delivered_on), dash(x.note)]),
          },
        ]
      : []),
    {
      title: "Cash advances",
      cols: [{ label: "Cutoff", w: 26 }, { label: "Days", w: 10, right: true }, { label: "Note", w: 46, indent: true }, { label: "Amount", w: 18, right: true }],
      rows: bale.map((b) => [formatPeriod(b.cutoff.period_start, b.cutoff.period_end), String(b.days), dash(b.note), b.amount ? d(b.amount) : "—"]),
    },
    {
      title: "Adjustments",
      cols: [{ label: "Cutoff", w: 26 }, { label: "Kind", w: 14 }, { label: "Reason", w: 42 }, { label: "Amount", w: 18, right: true }],
      // Newest cutoff first, and the newest entry first within a cutoff.
      rows: (adjustments ?? [])
        .toReversed()
        .sort((a, b) => (b.cutoff?.period_start ?? "").localeCompare(a.cutoff?.period_start ?? ""))
        .map((a) => [a.cutoff ? formatPeriod(a.cutoff.period_start, a.cutoff.period_end) : "—", ADJUSTMENT_KIND_LABEL[a.kind as keyof typeof ADJUSTMENT_KIND_LABEL] ?? (a.amount < 0 ? "Deducted" : "Paid"), a.reason, d(a.amount)]),
    },
    {
      title: "Government loans",
      cols: [{ label: "Loan", w: 40 }, { label: "First month", w: 20 }, { label: "Last month", w: 20 }, { label: "Monthly amount", w: 20, right: true }],
      rows: loans.filter((l) => !l.archived_at).map((l) => [GOVERNMENT_LOAN_KINDS[l.kind as keyof typeof GOVERNMENT_LOAN_KINDS]?.label ?? l.kind, formatMonthYear(l.first_month), l.last_month ? formatMonthYear(l.last_month) : "—", d(l.monthly_amount)]),
    },
    {
      title: "Previous employer pay",
      cols: [{ label: "Year", w: 40 }, { label: "Taxable pay", w: 30, right: true }, { label: "Tax withheld", w: 30, right: true }],
      rows: (previous ?? []).map((p) => [String(p.year), d(p.taxable_pay), d(p.tax_withheld)]),
    },
    {
      title: "Certificates of employment",
      cols: [{ label: "No.", w: 16 }, { label: "Pay shown", w: 14 }, { label: "Printed", w: 35 }, { label: "Released", w: 35 }],
      rows: prints.map((p) => [certificateNumber(p), p.with_pay ? "Yes" : "No", `${formatStampDate(p.printed_at)}, ${p.printedByName}`, p.released_at ? `${formatStampDate(p.released_at)}, ${p.releasedByName}` : "Not released"]),
    },
  ];

  // Attendance totals come from each saved payslip, so they match what was paid.
  const line = (l: RecordPayslipLine) => [l.label, count(l.daysWorked), count(l.halfDays), count(l.leaveDays), count(l.lateMinutes), count(l.overtimeMinutes), d(l.gross), d(l.net)];
  const payslipTables: RecordTable[] = payslipYears(payslips).map((y, i, all) => ({
    title: `Payslips and attendance, ${y.year}`,
    cols: [
      { label: "Cutoff", w: 17 },
      ...([["Days worked", 10], ["Half days", 9], ["Leave days", 9], ["Late and undertime (min)", 15], ["Overtime (min)", 12], ["Gross pay", 14], ["Net pay", 14]] as const).map(([label, w]) => ({ label, w, right: true })),
    ],
    rows: y.lines.map(line),
    total: line(y.total),
    note: i === all.length - 1 ? "Amounts are in pesos. Only approved and locked cutoffs are listed. Full payslips are downloaded separately." : undefined,
  }));

  const pair = [dailyRates, leaveAllowances];
  const empty = [...pair, ...tables].filter((t) => !t.rows.length).map((t) => t.title);
  // The generated types call the letterhead's fields strings, but each can be null.
  const l = letterhead as { [K in keyof NonNullable<typeof letterhead>]: string | null } | null;
  const pdf = await renderToBuffer(EmployeeRecordDocument({
    doc: {
      letterhead: { businessName: l?.business_name ?? null, address: l?.address ?? null, phoneNumbers: l?.phone_numbers ?? null, email: l?.email ?? null },
      printed: formatStamp(new Date()),
      name,
      no: e.employee_no,
      details,
      pair: pair.filter((t) => t.rows.length),
      tables: [...tables.filter((t) => t.rows.length), ...payslipTables],
      noEntries: noEntriesSentence([...empty, ...(payslipTables.length ? [] : ["Payslips"])]),
      hidden: maternity ? null : "Maternity leave and deliveries need the Payroll Approve permission, so they aren't shown.",
    },
  }));
  const res = pdfResponse(pdf, `employee-record-${e.employee_no}-${today}.pdf`, true);
  // REC-3: the period is January 1 of the print year.
  await logDownload("employee_record", `${today.slice(0, 4)}-01-01`, { employee_id: id });
  return res;
}
