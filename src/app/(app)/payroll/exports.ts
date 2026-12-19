import "server-only";
import Decimal from "decimal.js";
import { toCsv } from "@/lib/csv";
import { fullName } from "@/lib/names";
import { getCurrentAdmin } from "@/lib/auth";
import type { CutoffInfo, PayslipDoc } from "@/lib/pdf/documents";
import type { ReportHeader } from "@/lib/pdf/reports";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { formatDateWithWeekday, formatLongPeriod, formatPeriod, formatStamp } from "@/lib/dates";
import { LEAVE_LINES } from "@/lib/attendance";
import { AGENCIES, contributionBasis, tableOn } from "@/lib/contributions";
import { CUTOFF_STATUS_LABEL } from "@/lib/labels";
import { GOVERNMENT_LOAN_KINDS } from "@/lib/government-loans";
import { formatPeso, sum } from "@/lib/money";
import { withholdingBasis, withholdingOn } from "@/lib/withholding";
import { premiumOf, salaryWorking, taxDetail } from "@/lib/payslip";
import { loadContributionTables, loadCutoffPayroll, loadWithholdingTables } from "./payslips";

// Everything an export of one cutoff needs, after checking Payroll Export.
export async function loadCutoffExport(cutoffId: string) {
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "export")) return { error: "Exporting payroll needs the Payroll Export permission.", status: 403 as const };

  const supabase = await createClient();
  const { data: c, error } = await supabase
    .from("cutoffs")
    .select("id, period_start, period_end, pay_day, pay_month, half, status, archived_at")
    .eq("id", cutoffId)
    .maybeSingle();
  const failed = { error: "Couldn't load payroll for this download. Try again.", status: 503 as const };
  if (error) return failed;
  if (!c || c.archived_at) return { error: "No such cutoff.", status: 404 as const };
  const loaded = await Promise.all([
    loadCutoffPayroll(c),
    supabase.rpc("payslip_signatories"),
    supabase.from("employer").select("business_name, registered_name").maybeSingle(),
    loadContributionTables(),
    loadWithholdingTables(),
  ]).catch(() => null);
  if (!loaded) return failed;
  const [payroll, { data: signers, error: signerError }, { data: employer, error: employerError }, contributionTables, withholdingTables] = loaded;
  if (signerError || employerError) return failed;
  const rows = payroll?.rows ?? [];
  // The admins picked on the Employer page sign; none leaves the line blank.
  const signer = (kind: "prepared_by" | "approved_by") => (signers ?? []).find((x) => x.role_name === kind)?.display_name ?? null;

  const info: CutoffInfo = {
    period: formatPeriod(c.period_start, c.period_end),
    longPeriod: formatLongPeriod(c.period_start, c.period_end),
    payDay: formatDateWithWeekday(c.pay_day),
    status: CUTOFF_STATUS_LABEL[c.status],
    approved: c.status === "approved" || c.status === "locked",
    generated: formatStamp(new Date()),
    company: employer?.business_name?.trim() || employer?.registered_name?.trim() || "Example ERP",
    preparedBy: signer("prepared_by"),
    approvedBy: signer("approved_by"),
  };
  const docs: PayslipDoc[] = rows.map((r) => ({
    employee: {
      no: r.employee.employee_no,
      name: fullName(r.employee),
      job: r.employee.job_designation,
      department: r.employee.departments?.name ?? null,
    },
    payslip: r.payslip,
    // The working beside each contribution and the tax, from the tables the
    // payslip used: a version an approved cutoff used never changes.
    basis: {
      ...Object.fromEntries(
        AGENCIES.map(({ key }) => {
          // A month with only adjustments has an SSS base and owes no PhilHealth, so it has no working.
          if (key === "philhealth" && r.payslip.owes?.philhealth.isZero()) return [key, null];
          const table = r.payslip.contributionBase && tableOn(c.pay_month, key, contributionTables);
          const ph = key === "philhealth" && r.payslip.philhealthBase;
          return [key, table ? (ph ? contributionBasis(table, ph, formatPeso, `basic salary, daily rate × ${salaryWorking(r.payslip.dailyRate, ph)}`) : contributionBasis(table, r.payslip.contributionBase!, formatPeso)) : null];
        }),
      ),
      tax: (() => {
        if (r.payslip.yearEnd || r.payslip.minimumWageEarner) return taxDetail(r.payslip, formatPeso);
        const table = r.payslip.taxablePay && withholdingOn(c.period_end, withholdingTables);
        return table ? withholdingBasis(table, r.payslip.taxablePay!, formatPeso) : null;
      })(),
    } as PayslipDoc["basis"],
  }));
  return { cutoff: c, info, docs, rows };
}

// The Employer details and signers a report PDF prints (PAY-10); null when the read fails.
export async function loadReportHeader() {
  const supabase = await createClient();
  const [{ data: e, error }, { data: signers, error: signerError }] = await Promise.all([
    supabase.from("employer").select("business_name, registered_name, tin, address, zip_code, rdo_code, sss_no, philhealth_no, pagibig_no").maybeSingle(),
    supabase.rpc("payslip_signatories"),
  ]);
  if (error || signerError) return null;
  const signer = (kind: "prepared_by" | "approved_by") => (signers ?? []).find((x) => x.role_name === kind)?.display_name ?? null;
  const header: ReportHeader = {
    company: e?.business_name?.trim() || e?.registered_name?.trim() || "Example ERP",
    registeredName: e?.registered_name ?? null,
    tin: e?.tin ?? null,
    address: e?.address ?? null,
    zipCode: e?.zip_code ?? null,
    rdoCode: e?.rdo_code ?? null,
    generated: formatStamp(new Date()),
    preparedBy: signer("prepared_by"),
    approvedBy: signer("approved_by"),
  };
  return { header, employerNo: { sss: e?.sss_no ?? null, philhealth: e?.philhealth_no ?? null, pagibig: e?.pagibig_no ?? null } };
}

// File names like "payroll-register-2026-10-16.csv".
export function fileName(kind: string, periodStart: string, ext: string) {
  return `${kind}-${periodStart}${ext}`;
}

export function registerCsv(docs: PayslipDoc[]) {
  return toCsv(
    docs.map(({ employee: e, payslip: p }) => ({
      "Employee no.": e.no,
      Employee: e.name,
      "Job designation": e.job ?? "",
      Department: e.department ?? "",
      "Daily rate": p.dailyRate?.toFixed(2) ?? "",
      "Days worked": p.daysWorked,
      "Half days": p.halfDays,
      ...Object.fromEntries(LEAVE_LINES.map((k) => [k.label, p[k.days]])),
      Holidays: p.holidays.length,
      // Fixed pay (PAY-28): its days and their pay, in place of the attendance columns.
      "Fixed days": p.fixedDays,
      "Fixed days pay": (p.earnings?.fixedDays ?? new Decimal(0)).toFixed(2),
      "Paid days": p.paidDays.toString(),
      "Hourly rate": p.hourlyRate?.toFixed(2) ?? "",
      "Overtime hours": new Decimal(p.approvedOvertimeMinutes).dividedBy(60).toString(),
      "Overtime pay": p.overtimePay.toFixed(2),
      "Night hours": new Decimal(p.nightMinutes).dividedBy(60).toString(),
      "Night differential": p.nightDifferential.toFixed(2),
      "Regular-hours night hours": new Decimal(p.regularNightMinutes).dividedBy(60).toString(),
      "Regular-hours night differential": p.regularNightDifferential.toFixed(2),
      "Premium pay": premiumOf(p).toFixed(2),
      "Unused leave days": p.unusedLeaveDays,
      "Unused leave pay": (p.earnings?.unusedLeave ?? new Decimal(0)).toFixed(2),
      "13th month pay": (p.earnings?.thirteenthMonth ?? new Decimal(0)).toFixed(2),
      Gross: p.gross.toFixed(2),
      "Cash advance days": p.baleDays.toString(),
      "Cash advance": p.bale.toFixed(2),
      SSS: p.sss.toFixed(2),
      PhilHealth: p.philhealth.toFixed(2),
      "Pag-IBIG": p.pagibig.toFixed(2),
      "Taxable pay": p.taxablePay?.toFixed(2) ?? "",
      "Withholding tax": p.withholdingTax.toFixed(2),
      "Late/undertime": p.lateUndertime.toFixed(2),
      // One column per kind, so every row has the same columns (PAY-10).
      ...Object.fromEntries(
        Object.entries(GOVERNMENT_LOAN_KINDS).map(([kind, { label }]) => [label, sum(p.governmentLoans.filter((l) => l.kind === kind).map((l) => l.amount)).toFixed(2)]),
      ),
      Adjustments: p.adjustmentTotal.toFixed(2),
      "Net pay": p.net.toFixed(2),
    })),
  );
}

// What to pay each employee. The bank's own upload format isn't known yet
// (PAY-10), so this is a plain list the bank file can be made from.
export function payoutCsv(docs: PayslipDoc[], payDay: string) {
  return toCsv(
    docs
      .filter((d) => d.payslip.net.greaterThan(0))
      .map(({ employee: e, payslip: p }) => ({
        "Employee no.": e.no,
        Employee: e.name,
        "Net pay": p.net.toFixed(2),
        "Pay day": payDay,
      })),
  );
}

// Byte-order mark so Excel opens the CSV as UTF-8 (names with ñ stay readable).
// Left off a file made for an agency's upload, which may refuse it.
export function csvResponse(body: string, name: string, bom = true) {
  return new Response(bom ? `﻿${body}` : body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

export function pdfResponse(bytes: Uint8Array | Buffer, name: string, inline = false) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

// Logs a download, after the route's Payroll Export check: a report for the
// Reports & Exports steps (PAY-10), or a cutoff export or payslip PDF with its
// cutoff (REC-3). A failed write never blocks the download, so it is only logged.
export async function logDownload(
  report: Database["public"]["Enums"]["report_kind"],
  period: string,
  of?: { cutoff_id?: string; employee_id?: string },
) {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("report_downloads").insert({ report, period, ...of });
    if (error) console.error("[downloads] Not recorded:", error.message);
  } catch {}
}
