import "server-only";
import { cache } from "react";
import { peso, sum, type Money } from "@/lib/money";
import { loanPayments, loanRemittanceFigures, remittanceFigures, remitsFor, type Agency, type LoanPayment, type LoanRemittance, type Remittance } from "@/lib/contributions";
import { dueDate, urgentMonth, type DueRule, type MonthDue, type RemittanceAgency } from "@/lib/due-dates";
import type { CutoffFact, Download } from "@/lib/report-cards";
import { selectAll } from "@/lib/select-all";
import type { Database } from "@/lib/supabase/database.types";
import type { Payslip } from "@/lib/payslip";
import { createClient } from "@/lib/supabase/server";
import { withholdingReturn, type ReturnEmployee } from "@/lib/withholding-return";
import { certificateFigures, statutoryMinimumWages } from "@/lib/yearly";
import { loadPreviousEmployerPay, loadSavedPayslips, loadThirteenthMonthPayments } from "../payslips";

// Government reports (PAY-10), built only from payslips saved at approval, so
// they match what was paid. A cutoff counts in the month its pay period ends.

type SavedRow = Awaited<ReturnType<typeof loadSavedPayslips>>[number];

function groupByEmployee(rows: SavedRow[]) {
  const by = new Map<string, { employee: SavedRow["employee"]; payslips: Payslip[]; latest: { cutoffId: string; periodEnd: string } }>();
  for (const { employee, payslip, cutoffId, periodEnd } of rows) {
    const group = by.get(employee.id) ?? { employee, payslips: [], latest: { cutoffId, periodEnd } };
    if (periodEnd > group.latest.periodEnd) group.latest = { cutoffId, periodEnd };
    group.payslips.push(payslip);
    by.set(employee.id, group);
  }
  return by.values();
}

function lastDay(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const byName = <T extends { employee: { last_name: string; first_name: string } }>(a: T, b: T) =>
  `${a.employee.last_name} ${a.employee.first_name}`.localeCompare(`${b.employee.last_name} ${b.employee.first_name}`);

export type RemittanceRow = {
  employee: SavedRow["employee"];
  cutoffs: number;
  gross: Money;
  sent: Record<Agency, Remittance>;
  /** Government loan payments by kind, for SSS and Pag-IBIG (PAY-4); none on payslips saved before v19. */
  loans: LoanRemittance[];
  /** The same payments one per loan, for Pag-IBIG's STLRF (PAY-21). */
  loanPayments: LoanPayment[];
  /** The monthly basic salary PhilHealth was looked up on, for the EPRS file (PAY-22); null before v9. */
  philhealthBase: Money | null;
  /** The month's SSS and Pag-IBIG base, from the second cutoff's payslip, for the MSRF (PAY-21); null when it wasn't saved. */
  contributionBase: Money | null;
  /** Whether any payslip had contributions: false for contractual pay listed only for a loan. */
  covered: boolean;
};

// What's sent to SSS, PhilHealth and Pag-IBIG for each employee for one month:
// the employee's share, the employer's, and EC for SSS. Contractual and
// project-based pay has none, so they're left out unless a loan was taken (remitsFor).
export async function loadRemittances(year: number, month: number) {
  const mm = String(month).padStart(2, "0");
  const rows = await loadSavedPayslips(`${year}-${mm}-01`, `${year}-${mm}-${lastDay(year, month)}`);
  const by = groupByEmployee(rows);
  const out: RemittanceRow[] = [...by]
    .filter(({ payslips }) => remitsFor(payslips))
    .map(({ employee, payslips }) => ({
      employee,
      cutoffs: payslips.length,
      gross: sum(payslips.map((p) => p.gross)),
      sent: remittanceFigures(payslips),
      loans: loanRemittanceFigures(payslips),
      loanPayments: loanPayments(payslips),
      philhealthBase: payslips.findLast((p) => p.philhealthBase)?.philhealthBase ?? null,
      contributionBase: payslips.findLast((p) => p.contributionHalf === "month_end")?.contributionBase ?? null,
      covered: payslips.some((p) => !p.notCovered),
    }))
    .sort(byName);
  return { rows: out, cutoffs: new Set(rows.map((r) => r.cutoffId)).size };
}

// The first and latest months ("2026-11") with an approved cutoff, for the month picker.
export async function loadApprovedMonths() {
  const supabase = await createClient();
  const { data } = await supabase.from("cutoffs").select("pay_month").is("archived_at", null).in("status", ["approved", "locked"]).order("pay_month");
  const months = (data ?? []).map((c) => c.pay_month.slice(0, 7));
  return { first: months[0], latest: months.at(-1) };
}

export type RecordedRemittance ={ paidOn: string; referenceNo: string; note: string | null; changedBy: string; changedAt: string };

// A month's recorded remittances and BIR filing by agency (PAY-21), whether its
// second cutoff is approved, and each agency's due-date rule and moved date.
// Cached for the request: Reports & Exports reads it for the page and its cards.
export const loadRecordedRemittances = cache(async (year: number, month: number) => {
  const pay = `${year}-${String(month).padStart(2, "0")}-01`;
  const supabase = await createClient();
  const [{ data: records, error: recordsError }, { data: second, error: secondError }, { data: rules }, { data: moved }] = await Promise.all([
    supabase.from("remittances").select("agency, paid_on, reference_no, note, updated_by, updated_at").eq("month", pay),
    supabase.from("cutoffs").select("id").eq("pay_month", pay).eq("half", "month_end").is("archived_at", null).in("status", ["approved", "locked"]).maybeSingle(),
    supabase.from("due_date_rules").select("agency, day, december_day"),
    supabase.from("moved_due_dates").select("agency, due_on").eq("month", pay),
  ]);
  const people = [...new Set((records ?? []).flatMap((r) => (r.updated_by ? [r.updated_by] : [])))];
  const { data: names } = people.length ? await supabase.rpc("admin_names", { p_ids: people }) : { data: [] };
  const recorded: Partial<Record<RemittanceAgency, RecordedRemittance>> = {};
  for (const r of records ?? []) {
    recorded[r.agency] = {
      paidOn: r.paid_on,
      referenceNo: r.reference_no,
      note: r.note,
      changedBy: (names ?? []).find((n) => n.user_id === r.updated_by)?.display_name ?? "An admin",
      changedAt: r.updated_at,
    };
  }
  const due: Partial<Record<RemittanceAgency, { rule: DueRule; moved: string | null }>> = {};
  for (const r of rules ?? []) {
    due[r.agency] = { rule: { day: r.day, decemberDay: r.december_day }, moved: moved?.find((m) => m.agency === r.agency)?.due_on ?? null };
  }
  // failed: the records or the second cutoff couldn't be read, so "nothing recorded" isn't known.
  return { recorded, secondCutoffApproved: Boolean(second), due, failed: Boolean(recordsError || secondError) };
});

export type CertificateRow = {
  employee: SavedRow["employee"];
  /** The year's last approved cutoff, whose payslip a 2316 row opens. */
  latestCutoffId: string;
  gross: Money;
  adjustments: Money;
  contributions: Money;
  thirteenth: Money;
  /** Other benefits, unused leave past 12 days included (PAY-23). */
  otherBenefits: Money;
  /** 13th-month pay and other benefits are non-taxable up to ₱90,000 (TRAIN law). */
  nonTaxableThirteenth: Money;
  taxable: Money;
  withheld: Money;
  /** From a previous employer this year (PAY-23); ₱0 when none was entered. */
  previousTaxable: Money;
  previousWithheld: Money;
  /** The year's tax due, once the year-end adjustment has run (PAY-23); null before then. */
  taxDue: Money | null;
  /** On a minimum wage payslip at least once this year (PAY-14, PAY-21). */
  minimumWageEarner: boolean;
  nonTaxableLeave: Money;
  /** That pay's exempt boxes on the 2316, from the minimum wage payslips only. */
  exempt: ReturnType<typeof certificateFigures>["exempt"];
  /** The 2316's statutory minimum wage per day and per month; null if never a minimum wage earner this year. */
  statutoryMinimumWage: { perDay: Money; perMonth: Money } | null;
};

// The figures for each employee's Certificate of Compensation (BIR 2316) for a year.
// Cached for the request: Year-end reports reads it for its cards, Annex F and the alphalist.
export const loadCertificates = cache(async (year: number) => {
  const [rows, previous, payments] = await Promise.all([loadSavedPayslips(`${year}-01-01`, `${year}-12-31`), loadPreviousEmployerPay(year), loadThirteenthMonthPayments(year)]);
  const by = groupByEmployee(rows);
  const smw = statutoryMinimumWages(
    rows.map((r) => ({ employeeId: r.employee.id, periodEnd: r.periodEnd, minimumWageEarner: r.payslip.minimumWageEarner, dailyRate: r.payslip.dailyRate })),
  );
  const out: CertificateRow[] = [...by]
    .map(({ employee, payslips, latest }) => {
      const before = previous.get(employee.id);
      return {
        employee,
        latestCutoffId: latest.cutoffId,
        // The 13th month counts in the year it was paid (PAY-8, PAY-23).
        ...certificateFigures(payslips, payments ? String(payments.get(employee.id)?.amount ?? 0) : null),
        previousTaxable: peso(before?.taxablePay ?? 0),
        previousWithheld: peso(before?.withheld ?? 0),
        taxDue: payslips.findLast((p) => p.yearEnd)?.yearEnd?.due ?? null,
        minimumWageEarner: payslips.some((p) => p.minimumWageEarner),
        statutoryMinimumWage: smw.get(employee.id) ?? null,
      };
    })
    .sort(byName);
  return { rows: out, cutoffs: new Set(rows.map((r) => r.cutoffId)).size };
});

// A month's Monthly withholding return (BIR 1601-C, PAY-21): each employee's
// payslips from January to the month, so the month's share of the year's
// ₱90,000 ceiling is right. Cached for the request: the page and its card read it.
export const loadWithholdingReturn = cache(async (year: number, month: number) => {
  const mm = String(month).padStart(2, "0");
  const [rows, payments] = await Promise.all([loadSavedPayslips(`${year}-01-01`, `${year}-${mm}-${lastDay(year, month)}`), loadThirteenthMonthPayments(year)]);
  return { ...withholdingReturn(`${year}-${mm}-01`, returnEmployees(rows, payments)), cutoffs: new Set(rows.filter((r) => r.payMonth === `${year}-${mm}-01`).map((r) => r.cutoffId)).size };
});

// The year's twelve 1601-C item 25 amounts, January to December, for the
// Annual information return (BIR 1604-C, PAY-21), from one read of the year's payslips.
export async function loadMonthlyWithheld(year: number) {
  const [rows, payments] = await Promise.all([loadSavedPayslips(`${year}-01-01`, `${year}-12-31`), loadThirteenthMonthPayments(year)]);
  const employees = returnEmployees(rows, payments);
  return Array.from({ length: 12 }, (_, i) => withholdingReturn(`${year}-${String(i + 1).padStart(2, "0")}-01`, employees).withheld);
}

// Each employee's saved payslips and 13th-month payment, as the 1601-C reads them.
function returnEmployees(rows: SavedRow[], payments: Awaited<ReturnType<typeof loadThirteenthMonthPayments>>) {
  const by = new Map<string, ReturnEmployee>();
  for (const r of rows) {
    const paid = payments?.get(r.employee.id);
    const e = by.get(r.employee.id) ?? { payslips: [], thirteenthMonthPayment: paid ? String(paid.amount) : null };
    e.payslips.push({ ...r.payslip, payMonth: r.payMonth });
    by.set(r.employee.id, e);
  }
  return [...by.values()];
}

type ReportKind = Database["public"]["Enums"]["report_kind"];

// A period's logged downloads by report (PAY-10), each with who by name and when.
export async function loadDownloads(period: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("report_downloads").select("report, downloaded_by, downloaded_at").eq("period", period).is("cutoff_id", null);
  const people = [...new Set((data ?? []).map((d) => d.downloaded_by))];
  const { data: names } = people.length ? await supabase.rpc("admin_names", { p_ids: people }) : { data: [] };
  const out: Partial<Record<ReportKind, Download[]>> = {};
  for (const d of data ?? []) {
    (out[d.report] ??= []).push({ by: (names ?? []).find((n) => n.user_id === d.downloaded_by)?.display_name ?? "An admin", at: d.downloaded_at });
  }
  return out;
}

// What a card knows of the cutoff it waits on: approved or not, and when it
// was last approved (from its events), so only a later download ticks.
export async function loadCutoffFact(cutoff: { id: string; status: string } | undefined): Promise<CutoffFact> {
  if (!cutoff) return null;
  const approved = cutoff.status === "approved" || cutoff.status === "locked";
  if (!approved) return { id: cutoff.id, approved, approvedAt: null };
  const supabase = await createClient();
  const { data } = await supabase
    .from("cutoff_events")
    .select("created_at")
    .eq("cutoff_id", cutoff.id)
    .eq("to_status", "approved")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { id: cutoff.id, approved, approvedAt: data?.created_at ?? null };
}

// The most urgent month due within 7 days or late, for the Dashboard and Payroll
// line (PAY-21). Null when there's none.
export async function loadUrgentMonth(today: string) {
  const supabase = await createClient();
  const [{ data: seconds }, { data: records }, { data: rules }, { data: moved }] = await Promise.all([
    supabase.from("cutoffs").select("pay_month").eq("half", "month_end").is("archived_at", null).in("status", ["approved", "locked"]),
    selectAll((from, to) => supabase.from("remittances").select("agency, month").order("id").range(from, to)),
    supabase.from("due_date_rules").select("agency, day, december_day"),
    supabase.from("moved_due_dates").select("agency, month, due_on"),
  ]);
  // Only months whose second cutoff is approved can be due (dueStatus).
  const items: MonthDue[] = (seconds ?? []).flatMap((c) =>
    (rules ?? []).map((r) => ({
      month: c.pay_month,
      agency: r.agency,
      due: dueDate(c.pay_month, { day: r.day, decemberDay: r.december_day }, moved?.find((m) => m.agency === r.agency && m.month === c.pay_month)?.due_on),
      approved: true,
      recorded: records.some((x) => x.agency === r.agency && x.month === c.pay_month),
    })),
  );
  return urgentMonth(items, today);
}
