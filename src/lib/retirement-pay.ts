import Decimal from "decimal.js";
import { addDays } from "./cutoffs";
import { peso, type Money } from "./money";

export type RetirementPay =
  | { qualifies: true; years: number; dailyRate: Money; amount: Money; note: string | null }
  | { qualifies: false; reason: string };

// Whole months from one ISO date to another: a month counts once its day of the month comes round.
function monthsBetween(from: string, to: string) {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}

export const PAST_65 = "Past 65, the compulsory retirement age. Retirement pay is still due to an employee kept on by agreement.";

/**
 * Retirement pay under RA 7641 (PAY-26): aged 60 or more on the last day of work
 * (past 65 with a note: kept on by agreement, question 10 of the payroll dry run),
 * with at least 5 years of service, gets 22.5 days' pay a year of service at the
 * daily rate (the payslip's, on the cutoff's last day). A part-year of 6 months or more counts as a year.
 */
export function retirementPay(e: { birthDate: string | null; hireDate: string | null; lastDay: string; dailyRate: Decimal.Value | null }): RetirementPay {
  if (!e.birthDate) return { qualifies: false, reason: "Birthday not set" };
  if (!e.hireDate) return { qualifies: false, reason: "Hire date not set" };
  if (e.dailyRate == null) return { qualifies: false, reason: "No daily rate on the cutoff's last day" };
  const age = monthsBetween(e.birthDate, e.lastDay);
  if (age < 60 * 12) return { qualifies: false, reason: "Under 60" };
  // Service includes the last day of work.
  const months = monthsBetween(e.hireDate, addDays(e.lastDay, 1));
  const years = Math.floor(months / 12) + (months % 12 >= 6 ? 1 : 0);
  if (years < 5) return { qualifies: false, reason: "Less than 5 years" };
  const dailyRate = peso(e.dailyRate);
  const past65 = e.lastDay > `${Number(e.birthDate.slice(0, 4)) + 65}${e.birthDate.slice(4)}`;
  return { qualifies: true, years, dailyRate, amount: peso(dailyRate.times(22.5).times(years)), note: past65 ? PAST_65 : null };
}
