import type { Agency, Remittance } from "./contributions";
import { toCsv } from "./csv";
import { MONTHS } from "./dates";
import type { Money } from "./money";

// The agency upload files (PAY-22), built from the same remittance figures as
// the lists. Unconfirmed until a real upload works: PhilHealth's follows the
// 2017 EPRS advisory; SSS and Pag-IBIG get a plain CSV until we get their layouts.

export type AgencyFileRow = {
  employee: {
    last_name: string;
    first_name: string;
    middle_name: string | null;
    birth_date: string | null;
    hire_date: string | null;
    separated_on: string | null;
  } & Record<(typeof ID_NO)[Agency], string | null>;
  gross: Money;
  /** The monthly basic salary PhilHealth was looked up on; null on payslips saved before v9. */
  philhealthBase: Money | null;
  sent: Record<Agency, Remittance>;
};

export const ID_NO = { sss: "sss_no", philhealth: "philhealth_no", pagibig: "pagibig_no" } as const;

/**
 * The plain CSV for SSS or Pag-IBIG: ID number, last, first and middle name,
 * the month, the employee share (with what the employer paid for them), the
 * employer share, and EC for SSS. A missing ID number is left blank.
 */
export function plainAgencyCsv(agency: "sss" | "pagibig", month: string, rows: AgencyFileRow[]) {
  const sss = agency === "sss";
  const period = `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
  return toCsv({
    fields: [sss ? "SSS number" : "Pag-IBIG MID", "Last name", "First name", "Middle name", "Month", "Employee share", "Employer share", ...(sss ? ["EC"] : [])],
    data: rows.map((r) => [
      r.employee[ID_NO[agency]] ?? "",
      r.employee.last_name,
      r.employee.first_name,
      r.employee.middle_name ?? "",
      period,
      r.sent[agency].employee.toFixed(2),
      r.sent[agency].employer.toFixed(2),
      ...(sss ? [r.sent.sss.ec.toFixed(2)] : []),
    ]),
  });
}

const mdy = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const inMonth = (iso: string | null, month: string) => iso?.slice(0, 7) === month.slice(0, 7);

/** An employee's EPRS status for the month: separated, newly hired, no earnings or active, with its date. */
export function eprsStatus(r: AgencyFileRow, month: string): { status: "S" | "NH" | "NE" | "A"; effective: string | null } {
  if (inMonth(r.employee.separated_on, month)) return { status: "S", effective: r.employee.separated_on };
  if (inMonth(r.employee.hire_date, month)) return { status: "NH", effective: r.employee.hire_date };
  // shortcut: the day earnings stopped isn't kept, so the month's first day; confirm with PhilHealth (PAY-22).
  if (r.gross.isZero()) return { status: "NE", effective: month };
  return { status: "A", effective: null };
}

/** The monthly basic salary PhilHealth's premium was worked out on, or gross pay on payslips saved before it was kept. */
export const philhealthSalary = (r: AgencyFileRow) => r.philhealthBase ?? r.gross;

/**
 * PhilHealth's EPRS upload CSV, no header row: PIN (12 digits, no dashes),
 * monthly basic salary, status (NH, S, NE, A), effectivity date for NH, S and
 * NE, and birth date, dates as MM/DD/YYYY. A missing PIN is left blank.
 */
export function eprsCsv(month: string, rows: AgencyFileRow[]) {
  return toCsv(
    rows.map((r) => {
      const { status, effective } = eprsStatus(r, month);
      return [
        (r.employee.philhealth_no ?? "").replace(/\D/g, ""),
        philhealthSalary(r).toFixed(2),
        status,
        effective ? mdy(effective) : "",
        r.employee.birth_date ? mdy(r.employee.birth_date) : "",
      ];
    }),
  );
}
