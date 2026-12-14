import { AGENCIES, type Agency } from "./contributions";
import { pickMonth, shiftMonth } from "./dates";

// Due dates for remittances and the Monthly withholding return (BIR 1601-C)
// filing (PAY-21). Dates are YYYY-MM-DD in Manila.

export type RemittanceAgency = Agency | "bir";
export const REMITTANCE_AGENCIES: { key: RemittanceAgency; label: string }[] = [...AGENCIES, { key: "bir", label: "BIR" }];

/** Day N of the next month, or its last day when day is null. December can have its own day of January. */
export type DueRule = { day: number | null; decemberDay: number | null };

/** A month's ("2027-01-01") due date: a moved date wins, else the rule in the next month. */
export function dueDate(month: string, rule: DueRule, moved?: string | null): string {
  if (moved) return moved;
  const next = shiftMonth(month.slice(0, 7), 1);
  const day = (month.slice(5, 7) === "12" ? rule.decemberDay : null) ?? rule.day;
  return day === null ? pickMonth(next, month).to : `${next}-${String(day).padStart(2, "0")}`;
}

export type DueStatus = "none" | "upcoming" | "soon" | "late" | "recorded";

const DAY = 86_400_000;

/**
 * Where a month's remittance or filing stands. Nothing is due before the
 * month's second cutoff is approved. Due soon from 7 days before the due date,
 * late the day after it.
 */
export function dueStatus(f: { due: string; today: string; approved: boolean; recorded: boolean }): DueStatus {
  if (f.recorded) return "recorded";
  if (!f.approved) return "none";
  if (f.today > f.due) return "late";
  return Date.parse(f.due) - Date.parse(f.today) <= 7 * DAY ? "soon" : "upcoming";
}

export type MonthDue = { month: string; agency: RemittanceAgency; due: string; approved: boolean; recorded: boolean };

/**
 * The most urgent month for the Dashboard and Payroll line (PAY-21): the month
 * holding the earliest due date that is due soon or late. Its agencies due soon
 * or late, their earliest due date, and whether any is late. Null when nothing
 * is due within 7 days or late.
 */
export function urgentMonth(items: MonthDue[], today: string) {
  const open = items.map((i) => ({ ...i, status: dueStatus({ ...i, today }) })).filter((i) => i.status === "soon" || i.status === "late");
  if (!open.length) return null;
  const first = open.reduce((a, b) => (b.due < a.due ? b : a));
  const same = open.filter((i) => i.month === first.month);
  return { month: first.month, due: first.due, late: same.some((i) => i.status === "late"), agencies: same.map((i) => i.agency) };
}
