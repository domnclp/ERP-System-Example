import { LEAVE_LINES } from "./attendance";
import { formatDayRange } from "./dates";
import { sum, type Money } from "./money";
import type { Payslip } from "./payslip";

// What the copy of an employee's record works out for itself (REC-9). Pure.

type SavedPayslip = {
  payMonth: string;
  periodStart: string;
  periodEnd: string;
  payslip: Pick<Payslip, "daysWorked" | "halfDays" | "lateMinutes" | "undertimeMinutes" | "approvedOvertimeMinutes" | "gross" | "net" | (typeof LEAVE_LINES)[number]["days"]>;
};

export type RecordPayslipLine = { label: string; daysWorked: number; halfDays: number; leaveDays: number; lateMinutes: number; overtimeMinutes: number; gross: Money; net: Money };

/**
 * Saved payslips by the year of their pay month, as the reports count them,
 * oldest first, each year with its total. Cutoffs are named without the year.
 */
export function payslipYears(payslips: SavedPayslip[]): { year: string; lines: RecordPayslipLine[]; total: RecordPayslipLine }[] {
  const years = Map.groupBy(payslips.toSorted((a, b) => a.periodStart.localeCompare(b.periodStart)), (p) => p.payMonth.slice(0, 4));
  return [...years].sort(([a], [b]) => a.localeCompare(b)).map(([year, saved]) => {
    const lines = saved.map(({ periodStart, periodEnd, payslip: p }) => ({
      label: formatDayRange(periodStart, periodEnd),
      daysWorked: p.daysWorked,
      halfDays: p.halfDays,
      leaveDays: LEAVE_LINES.reduce((t, l) => t + (p[l.days] ?? 0), 0),
      lateMinutes: p.lateMinutes + p.undertimeMinutes,
      overtimeMinutes: p.approvedOvertimeMinutes,
      gross: p.gross,
      net: p.net,
    }));
    const count = (k: "daysWorked" | "halfDays" | "leaveDays" | "lateMinutes" | "overtimeMinutes") => lines.reduce((t, l) => t + l[k], 0);
    return {
      year,
      lines,
      total: {
        label: `Total for ${year}`,
        daysWorked: count("daysWorked"),
        halfDays: count("halfDays"),
        leaveDays: count("leaveDays"),
        lateMinutes: count("lateMinutes"),
        overtimeMinutes: count("overtimeMinutes"),
        gross: sum(lines.map((l) => l.gross)),
        net: sum(lines.map((l) => l.net)),
      },
    };
  });
}

/** The sections with no rows as one sentence: "Maternity leave, deliveries and previous employer pay." Null when every section has rows. */
export function noEntriesSentence(titles: string[]): string | null {
  if (!titles.length) return null;
  const [first, ...rest] = titles;
  // British English lists have no comma before "and".
  return `${new Intl.ListFormat("en-GB").format([first!, ...rest.map((t) => t[0]!.toLowerCase() + t.slice(1))])}.`;
}
