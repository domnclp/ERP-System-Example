import "server-only";
import { peso, sum, type Money } from "@/lib/money";
import { loanRemittanceFigures, remittanceFigures, type Agency, type LoanRemittance, type Remittance } from "@/lib/contributions";
import type { Payslip } from "@/lib/payslip";
import { createClient } from "@/lib/supabase/server";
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
};

// What's sent to SSS, PhilHealth and Pag-IBIG for each employee for one month:
// the employee's share, the employer's, and EC for SSS.
export async function loadRemittances(year: number, month: number) {
  const mm = String(month).padStart(2, "0");
  const rows = await loadSavedPayslips(`${year}-${mm}-01`, `${year}-${mm}-${lastDay(year, month)}`);
  const by = groupByEmployee(rows);
  const out: RemittanceRow[] = [...by]
    .map(({ employee, payslips }) => ({
      employee,
      cutoffs: payslips.length,
      gross: sum(payslips.map((p) => p.gross)),
      sent: remittanceFigures(payslips),
      loans: loanRemittanceFigures(payslips),
    }))
    .sort(byName);
  return { rows: out, cutoffs: new Set(rows.map((r) => r.cutoffId)).size };
}

export type RecordedRemittance = { paidOn: string; referenceNo: string; note: string | null; changedBy: string; changedAt: string };

// A month's recorded remittances by agency (PAY-21), and whether its second
// cutoff is approved, which they need.
export async function loadRecordedRemittances(year: number, month: number) {
  const pay = `${year}-${String(month).padStart(2, "0")}-01`;
  const supabase = await createClient();
  const [{ data: records }, { data: second }] = await Promise.all([
    supabase.from("remittances").select("agency, paid_on, reference_no, note, updated_by, updated_at").eq("month", pay),
    supabase.from("cutoffs").select("id").eq("pay_month", pay).eq("half", "month_end").is("archived_at", null).in("status", ["approved", "locked"]).maybeSingle(),
  ]);
  const people = [...new Set((records ?? []).flatMap((r) => (r.updated_by ? [r.updated_by] : [])))];
  const { data: names } = people.length ? await supabase.rpc("admin_names", { p_ids: people }) : { data: [] };
  const recorded: Partial<Record<Agency, RecordedRemittance>> = {};
  for (const r of records ?? []) {
    recorded[r.agency] = {
      paidOn: r.paid_on,
      referenceNo: r.reference_no,
      note: r.note,
      changedBy: (names ?? []).find((n) => n.user_id === r.updated_by)?.display_name ?? "An admin",
      changedAt: r.updated_at,
    };
  }
  return { recorded, secondCutoffApproved: Boolean(second) };
}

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
export async function loadCertificates(year: number) {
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
}
