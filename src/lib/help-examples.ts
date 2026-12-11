// Worked examples for Help (SYS-11), worked out by the payslip itself so they can't drift from pay.
import Decimal from "decimal.js";
import type { ContributionTable } from "./contributions";
import { cutoffDays, eachDay } from "./cutoffs";
import { formatPeso } from "./money";
import { computePayslip, contributionLine, tookOf, type PayslipInput } from "./payslip";
import type { WithholdingTable } from "./withholding";

export const EXAMPLE_RATE = "645.00";
export const EXAMPLE_DAYS = 13;

/**
 * One month at ₱645 a day, 13 days worked on each cutoff, with the tables in force on `monthStart`
 * (PAY-4, PAY-14): the first cutoff, then the month-end cutoff that uses what the first took.
 */
export function deductionExample(monthStart: string, tables: ContributionTable[], withholding: WithholdingTable[], minimumWage: Decimal.Value | null) {
  const [y, m] = monthStart.split("-").map(Number);
  const monthEnd = `${monthStart.slice(0, 8)}${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const half = (start: string, end: string, contributions: PayslipInput["contributions"]) =>
    computePayslip({
      periodEnd: end,
      days: cutoffDays(start, end, [], []).days,
      entries: eachDay(start, end)
        .slice(0, EXAMPLE_DAYS)
        .map((date) => ({ date, status: "present", timeIn: "07:30", timeOut: "17:00", excused: false })),
      rates: [{ dailyRate: EXAMPLE_RATE, effectiveDate: monthStart }],
      contributions,
      baleDays: 0,
      withholdingTables: withholding,
      employmentType: "regular",
      minimumWage,
      overtime: [],
      work: { start: "07:30", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [], graceMinutes: 15 },
      separatedOn: null,
      holidaysBefore: monthStart,
      settings: { nightDifferentialPercent: 10 },
    });

  const first = half(monthStart, `${monthStart.slice(0, 8)}15`, { half: "first", tables, on: monthStart, takenOn: "the month-end cutoff" });
  const second = half(`${monthStart.slice(0, 8)}16`, monthEnd, {
    half: "month_end",
    tables,
    on: monthStart,
    first: { label: "the first cutoff", took: tookOf(first) },
  });
  const working = (agency: "sss" | "philhealth" | "pagibig") => contributionLine(second, agency, formatPeso).detail ?? null;
  return { first, second, working: { sss: working("sss"), philhealth: working("philhealth"), pagibig: working("pagibig") } };
}
