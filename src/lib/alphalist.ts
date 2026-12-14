import Decimal from "decimal.js";
import { toCsv } from "./csv";
import type { EmploymentType, SeparationReason } from "./labels";
import { sum } from "./money";
import { PHILHEALTH_DAYS_A_MONTH } from "./payslip";
import { certificateLines, type CertificatePage } from "./pdf/reports";

// The year's alphalist for the Annual information return (BIR 1604-C, PAY-21),
// as the DAT file BIR's Validation Module opens, and the same columns as CSV.
// Pure. Fields follow RMC 25-2024 Annex A: the v7.0 layout (RMC 7-2021 Annex A)
// plus SUBS_FILING, TAX_CREDIT_PERA and Schedule 2's NONTAX_BASIC_SAL. BIR
// doesn't publish the separator, quoting or line endings; the page says to
// check the file in the module before sending it.

/** One employee's year: the 2316 figures plus what the alphalist adds. */
export type AlphalistEmployee = Pick<
  CertificatePage,
  | "gross" | "adjustments" | "thirteenth" | "otherBenefits" | "nonTaxableThirteenth" | "nonTaxableLeave" | "exempt"
  | "contributions" | "taxable" | "withheld" | "previousTaxable" | "previousWithheld" | "taxDue" | "minimumWageEarner" | "statutoryMinimumWage"
> & {
  lastName: string;
  firstName: string;
  middleName: string | null;
  tin: string | null;
  /** The year's first and last day of employment, "2026-01-01". */
  from: string;
  to: string;
  employmentType: EmploymentType;
  /** Set only when they left within the year. */
  separationReason: SeparationReason | null;
  /** The withholding tax on the year-end tax adjustment payslip: withheld in December, or a refund when below zero. Null before it. */
  yearEndAdjustment: Decimal | null;
  substitutedFiling: boolean;
};

/** The employer's TIN (9 digits) and branch code (4), from "123-456-789-000"; null when either is missing. */
export function employerKeys(tin: string | null) {
  const digits = (tin ?? "").replace(/\D/g, "");
  return digits.length === 12 ? { tin: digits.slice(0, 9), branch: digits.slice(9).padStart(4, "0") } : null;
}
export type EmployerKeys = NonNullable<ReturnType<typeof employerKeys>>;
export const MISSING_TIN = "Add the company's TIN with its branch code (123-456-789-000) on the Employer page, then download again.";

/** TIN + branch + MMDDYYYY + 1604C.DAT (RMC 7-2021 Annex B); the return period is December 31. */
export const alphalistFileName = (k: EmployerKeys, year: number) => `${k.tin}${k.branch}1231${year}1604C.DAT`;

type Field = { name: string; value: (e: AlphalistEmployee) => string; text?: boolean; total?: boolean };

const mdy = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const zero = new Decimal(0);
const amount = (name: string, pick: (e: AlphalistEmployee) => Decimal.Value): Field => ({ name, value: (e) => new Decimal(pick(e)).toFixed(2), total: true });
const nothing = (...names: string[]) => names.map((n) => amount(n, () => zero));
const text = (name: string, pick: (e: AlphalistEmployee) => string, width = 30): Field => ({
  name,
  value: (e) => pick(e).toUpperCase().replace(/"/g, "").slice(0, width),
  text: true,
});
const digits = (tin: string | null) => (tin ?? "").replace(/\D/g, "");

// shortcut: no nationality on employee records, so everyone is Filipino; add a field if a foreign national is hired.
const NATIONALITY = "FILIPINO";
// shortcut: the region code's format (TEXT 4, "9999") isn't explained by BIR, so it's left blank; fill it once the module shows what it wants.
const REGION = "";
const DAYS_A_YEAR = PHILHEALTH_DAYS_A_MONTH * 12; // the company's 26-day month (PAY-4)

const STATUS: Record<EmploymentType, string> = { regular: "R", contractual: "CP", project_based: "CP" };
const reason = (r: SeparationReason | null) => (r === null ? "NA" : r === "retired" ? "R" : r === "deceased" ? "D" : "T");

// The withholding as the alphalist splits it: before December's adjustment, withheld in it, refunded by it.
function withholding(e: AlphalistEmployee) {
  const adj = e.yearEndAdjustment ?? zero;
  return { before: e.withheld.minus(adj), december: Decimal.max(adj, 0), refunded: Decimal.max(adj.negated(), 0) };
}

const names: Field[] = [
  text("LAST_NAME", (e) => e.lastName),
  text("FIRST_NAME", (e) => e.firstName),
  text("MIDDLE_NAME", (e) => e.middleName ?? ""),
  { name: "REGION_NUM", value: () => REGION, text: true },
];

const previous = (schedule: "D1" | "D2"): Field[] =>
  schedule === "D1"
    ? [
        amount("PREV_NONTAX_GROSS_COMP_INCOME", (e) => e.previousTaxable),
        ...nothing("PREV_NONTAX_BASIC_SMW", "PREV_NONTAX_13TH_MONTH", "PREV_NONTAX_DE_MINIMIS", "PREV_NONTAX_SSS_ETC", "PREV_NONTAX_SALARIES", "PREV_TOTAL_NONTAX_COMP_INCOME", "PREV_TAXABLE_BASIC_SALARY", "PREV_TAXABLE_13TH_MONTH"),
        amount("PREV_TAXABLE_SALARIES", (e) => e.previousTaxable),
        amount("PREV_TOTAL_TAXABLE", (e) => e.previousTaxable),
      ]
    : [
        amount("PREV_NONTAX_GROSS_COMP_INCOME", (e) => e.previousTaxable),
        ...nothing("PREV_NONTAX_BASIC_SMW", "PREV_NONTAX_HOLIDAY_PAY", "PREV_NONTAX_OVERTIME_PAY", "PREV_NONTAX_NIGHT_DIFF", "PREV_NONTAX_HAZARD_PAY", "PREV_NONTAX_13TH_MONTH", "PREV_NONTAX_DE_MINIMIS", "PREV_NONTAX_SSS_ETC", "PREV_NONTAX_SALARIES", "PREV_TOTAL_NONTAX_COMP_INCOME", "PREV_TAXABLE_13TH_MONTH"),
        amount("PREV_TAXABLE_SALARIES", (e) => e.previousTaxable),
        amount("PREV_TOTAL_TAXABLE", (e) => e.previousTaxable),
      ];

const lines = (e: AlphalistEmployee) => certificateLines({ ...e, no: "", name: "", tin: null, address: null, birthDate: null });

// From GROSS_COMP_INCOME to the end: the same in both schedules but for Schedule 2's last field.
const tail = (schedule: "D1" | "D2"): Field[] => [
  // Gross taxable compensation, present and previous (2316 item 23); with no personal exemptions it's also the net.
  amount("GROSS_COMP_INCOME", (e) => lines(e).grossTaxable),
  amount("NET_TAXABLE_COMP_INCOME", (e) => lines(e).grossTaxable),
  amount("TAX_DUE", (e) => e.taxDue ?? zero),
  amount("PREV_TAX_WTHLD", (e) => e.previousWithheld),
  amount("PRES_TAX_WTHLD", (e) => withholding(e).before),
  amount("AMT_WTHLD_DEC", (e) => withholding(e).december),
  amount("OVER_WTHLD", (e) => withholding(e).refunded),
  amount("ACTUAL_AMT_WTHLD", (e) => e.withheld),
  text("NATIONALITY", () => NATIONALITY),
  text("EMPLOYMENT_STATUS", (e) => STATUS[e.employmentType], 2),
  text("REASON_SEPARATION", (e) => reason(e.separationReason), 2),
  text("SUBS_FILING", (e) => (e.substitutedFiling ? "Y" : "N"), 2),
  ...nothing("TAX_CREDIT_PERA"),
  ...(schedule === "D2" ? [amount("NONTAX_BASIC_SAL", (e) => e.exempt.minimumWage)] : []),
];

const dates: Field[] = [
  { name: "EMPLOYMENT_FROM", value: (e) => mdy(e.from) },
  { name: "EMPLOYMENT_TO", value: (e) => mdy(e.to) },
];

/** Schedule 1: employees other than minimum wage earners (D1, fields 7 to 49). */
const SCHEDULE_1: Field[] = [
  { name: "TIN", value: (e) => digits(e.tin).slice(0, 9) },
  { name: "BRANCH_CODE", value: (e) => digits(e.tin).slice(9).padStart(4, "0") },
  ...names,
  ...previous("D1"),
  ...dates,
  amount("PRES_NONTAX_GROSS_COMP_INCOME", (e) => lines(e).grossComp),
  amount("NONTAX_BASIC_SAL", (e) => e.exempt.minimumWage),
  amount("PRES_NONTAX_13TH_MONTH", (e) => e.nonTaxableThirteenth),
  amount("PRES_NONTAX_DE_MINIMIS", (e) => e.nonTaxableLeave),
  amount("PRES_NONTAX_SSS_ETC", (e) => e.contributions),
  amount("PRES_NONTAX_SALARIES", (e) => lines(e).otherNonTaxable),
  amount("PRES_TOTAL_NONTAX_COMP_INCOME", (e) => lines(e).nonTaxable),
  amount("TAX_BASIC_SAL", (e) => lines(e).taxableOther),
  amount("PRES_TAXABLE_13TH_MONTH", (e) => lines(e).taxableThirteenth),
  ...nothing("PRES_TAXABLES_SALARIES"),
  amount("PRES_TOTAL_COMP", (e) => e.taxable),
  ...tail("D1"),
];

/** Schedule 2: minimum wage earners (D2, fields 7 to 59). */
const SCHEDULE_2: Field[] = [
  SCHEDULE_1[0],
  SCHEDULE_1[1],
  ...names,
  ...previous("D2"),
  ...dates,
  amount("PRES_NONTAX_GROSS_COMP_INCOME", (e) => lines(e).grossComp),
  amount("PRES_NONTAX_BASIC_SMW_DAY", (e) => e.statutoryMinimumWage?.perDay ?? zero),
  amount("PRES_NONTAX_BASIC_SMW_MONTH", (e) => e.statutoryMinimumWage?.perMonth ?? zero),
  amount("PRES_NONTAX_BASIC_SMW_YEAR", (e) => (e.statutoryMinimumWage?.perMonth ?? zero).times(12)),
  { name: "FACTOR_USED", value: () => String(DAYS_A_YEAR) },
  amount("PRES_NONTAX_HOLIDAY_PAY", (e) => e.exempt.holiday),
  amount("PRES_NONTAX_OVERTIME_PAY", (e) => e.exempt.overtime),
  amount("PRES_NONTAX_NIGHT_DIFF", (e) => e.exempt.nightDifferential),
  ...nothing("PRES_NONTAX_HAZARD_PAY"),
  amount("PRES_NONTAX_13TH_MONTH", (e) => e.nonTaxableThirteenth),
  amount("PRES_NONTAX_DE_MINIMIS", (e) => e.nonTaxableLeave),
  amount("PRES_NONTAX_SSS_ETC", (e) => e.contributions),
  amount("PRES_NONTAX_SALARIES", (e) => lines(e).otherNonTaxable),
  amount("PRES_TOTAL_NONTAX_COMP_INCOME", (e) => lines(e).nonTaxable),
  amount("PRES_TAXABLE_13TH_MONTH", (e) => lines(e).taxableThirteenth),
  amount("PRES_TAXABLE_SALARIES", (e) => lines(e).taxableOther),
  amount("PRES_TOTAL_COMP", (e) => e.taxable),
  ...tail("D2"),
];

const SCHEDULES = [
  { detail: "D1", control: "C1", fields: SCHEDULE_1 },
  { detail: "D2", control: "C2", fields: SCHEDULE_2 },
] as const;

const EMPLOYER_FIELDS = ["SCHEDULE_NUM", "FTYPE_CODE", "TIN_EMPYR", "BRANCH_CODE_EMPLYR", "RETRN_PERIOD"];

/** Each schedule's column names, as the CSV heads them: the DAT's detail fields, sequence number included. */
export const alphalistColumns = (schedule: 1 | 2) => [...EMPLOYER_FIELDS, "SEQ_NUM", ...SCHEDULES[schedule - 1].fields.map((f) => f.name)];

/**
 * The year's records, by schedule: each detail row and the control row of
 * totals, as unquoted values. A minimum wage earner at any point in the year
 * lands in Schedule 2 (PAY-21). Sorted by last name, as given.
 */
export function alphalistRecords(year: number, k: EmployerKeys | null, employees: AlphalistEmployee[]) {
  const period = `12/31/${year}`;
  const employer = (code: string) => [code, "1604C", k?.tin ?? "", k?.branch ?? "", period];
  return SCHEDULES.map((s, i) => {
    const people = employees.filter((e) => e.minimumWageEarner === (i === 1));
    const details = people.map((e, n) => [...employer(s.detail), String(n + 1), ...s.fields.map((f) => f.value(e))]);
    const totals = s.fields.filter((f) => f.total).map((f) => sum(people.map((e) => f.value(e))).toFixed(2));
    return { fields: s.fields, details, control: [...employer(s.control), ...totals] };
  });
}

const quote = (fields: Field[], row: string[]) => row.map((v, i) => (fields[i - 6]?.text ? `"${v}"` : v)).join(",");

/** The DAT text: the header, then D1 and C1, then D2 and C2, comma-separated, text in double quotes, CRLF line ends. */
export function alphalistDat(year: number, k: EmployerKeys, employees: AlphalistEmployee[]) {
  const lines = [`H1604C,${k.tin},${k.branch},12/31/${year}`];
  for (const s of alphalistRecords(year, k, employees)) {
    if (!s.details.length) continue;
    lines.push(...s.details.map((d) => quote(s.fields, d)), s.control.join(","));
  }
  return lines.map((l) => `${l}\r\n`).join("");
}

/** One schedule as CSV, with the DAT's column names: each employee, then a C1 or C2 row with the totals under their columns. */
export function alphalistCsv(year: number, k: EmployerKeys | null, employees: AlphalistEmployee[], schedule: 1 | 2) {
  const s = alphalistRecords(year, k, employees)[schedule - 1];
  const fields = alphalistColumns(schedule);
  const totals = [...s.control.slice(5)];
  const control = [...s.control.slice(0, 5), "", ...s.fields.map((f) => (f.total ? totals.shift()! : ""))];
  return toCsv({ fields, data: [...s.details, control] });
}
