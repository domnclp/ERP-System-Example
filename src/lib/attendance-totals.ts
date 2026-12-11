import type Decimal from "decimal.js";
import { savedDay, type SavedRow, type WorkDay } from "./attendance";
import { overtimeMinutes, overtimeParts } from "./attendance-requests";
import { keptBale } from "./cutoff-membership";
import { sum } from "./money";

// One employee's bale and overtime over a cutoff, read the same way by the
// Attendance table and by payroll, so the table matches the payslip. Pure.
export function attendanceTotals(
  p: {
    days: (SavedRow & { overtime_decision?: string | null; overtime_minutes?: number | null })[];
    bale: { days: Decimal.Value; decision?: string | null }[];
    overtime: { minutes: number; status: string; work_date: string }[];
  },
  work: WorkDay,
  open: boolean,
) {
  // Approved overtime: legacy requests on their date (no times, so no night of
  // their own), and a saved day's approved minutes split by calendar date (PAY-11).
  const approved: { date: string; minutes: number; night?: number }[] = [
    ...p.overtime.filter((o) => o.status === "approved").map((o) => ({ date: o.work_date, minutes: o.minutes })),
    ...p.days.flatMap((d) => {
      if (d.overtime_decision !== "approved" || !d.overtime_minutes) return [];
      const saved = savedDay(d);
      return overtimeParts(d.work_date, d.overtime_minutes, d.status, saved.overtimeIn, saved.overtimeOut, work, saved.sessions.nextDay, saved.sessions.fieldDay);
    }),
  ];
  return {
    /** Bale days that weren't rejected. */
    baleDays: sum(keptBale(p.bale).map((b) => b.days)),
    approvedOvertime: approved,
    approvedOvertimeMinutes: approved.reduce((t, o) => t + o.minutes, 0),
    /** Days with overtime nobody has decided, while the cutoff is Open. */
    pendingOvertimeDays: open ? p.days.filter((d) => {
      const saved = savedDay(d);
      return d.overtime_decision == null && overtimeMinutes(d.status, saved.overtimeIn, saved.overtimeOut, work, saved.sessions.nextDay, saved.sessions.fieldDay);
    }).length : 0,
  };
}
