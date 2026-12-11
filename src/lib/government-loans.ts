import type { Agency } from "./contributions";

// The government loan kinds (PAY-4). The agency follows from the kind; a new
// kind is a code change and a change to the database's check.
export const GOVERNMENT_LOAN_KINDS = {
  sss_salary: { label: "SSS salary loan", agency: "sss" },
  sss_calamity: { label: "SSS calamity loan", agency: "sss" },
  pagibig_multi_purpose: { label: "Pag-IBIG multi-purpose loan", agency: "pagibig" },
  pagibig_calamity: { label: "Pag-IBIG calamity loan", agency: "pagibig" },
} as const satisfies Record<string, { label: string; agency: Agency }>;

export type GovernmentLoanKind = keyof typeof GOVERNMENT_LOAN_KINDS;

const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));

// Months still to deduct on `today` (a Manila date), counting this month.
export function monthsLeft(loan: { firstMonth: string; lastMonth: string }, today: string): number {
  const from = Math.max(monthIndex(today), monthIndex(loan.firstMonth));
  return Math.max(0, monthIndex(loan.lastMonth) - from + 1);
}
