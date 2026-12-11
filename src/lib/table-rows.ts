import Decimal from "decimal.js";
import Papa from "papaparse";
import { AGENCIES, type Agency, type ContributionRow, type Share } from "./contributions";
import { formatPeso } from "./money";
import type { WithholdingRow } from "./withholding";

// Turns the rows of a contribution or withholding table, as typed in the grid
// (or read from an upload), into the stored shape, after the checks every
// version must pass: amounts that read, nothing negative, the first row from
// ₱0, rows going up with no gaps or overlaps, and only the last row open-ended
// (PAY-4, PAY-14). Each error names its row. Pure: no database.

/** One grid row, as typed: every field a string. */
export type TypedRow = Record<string, string>;
type Result<T> = { rows: T[] } | { errors: string[] };

const AMOUNT = /^-?\d+(\.\d{1,2})?$/;
const PERCENT = /^-?\d+(\.\d{1,4})?$/;
const MAX_ERRORS = 5;

function reader(errors: string[]) {
  return (row: number, value: string | undefined, label: string, pattern = AMOUNT) => {
    const v = (value ?? "").trim().replace(/[,₱]/g, "");
    if (!pattern.test(v)) {
      errors.push(`Row ${row}: enter ${label} as a number, like ${pattern === AMOUNT ? "5249.99" : "2.5"}.`);
      return null;
    }
    const d = new Decimal(v);
    if (d.isNegative()) {
      errors.push(`Row ${row}: ${label} can't be negative.`);
      return null;
    }
    if (pattern === PERCENT && d.greaterThan(100)) {
      errors.push(`Row ${row}: ${label} can't be over 100%.`);
      return null;
    }
    return d;
  };
}

const done = <T>(errors: string[], rows: T[]): Result<T> => (errors.length ? { errors: errors.slice(0, MAX_ERRORS) } : { rows });

export function contributionRowsFrom(typed: TypedRow[]): Result<ContributionRow> {
  const errors: string[] = [];
  if (!typed.length) return { errors: ["Add at least one row."] };
  const read = reader(errors);
  const rows: ContributionRow[] = [];
  let prevTo: Decimal | null = null;

  typed.forEach((t, i) => {
    const n = i + 1;
    const last = i === typed.length - 1;
    const share = (kindKey: string, valueKey: string, label: string) => {
      const kind = t[kindKey] === "percent" ? "percent" : "fixed";
      const value = read(n, t[valueKey], label, kind === "percent" ? PERCENT : AMOUNT);
      return value ? { kind, value: value.toNumber() } as const : null;
    };
    const from = read(n, t.from, "Pay from");
    const openEnded = !(t.to ?? "").trim();
    const to = openEnded ? null : read(n, t.to, "Pay to");
    const employee = share("employeeKind", "employee", "the employee share");
    const employer = share("employerKind", "employer", "the employer share");
    const ec = (t.ec ?? "").trim() ? read(n, t.ec, "EC") : new Decimal(0);

    if (from) {
      if (i === 0 && !from.isZero()) errors.push(`Row 1 starts at ${formatPeso(from)}. Start it at ₱0.00, so every pay amount has a bracket.`);
      if (prevTo && !from.equals(prevTo.plus(0.01))) {
        errors.push(`Row ${n} starts at ${formatPeso(from)}, but row ${n - 1} ended at ${formatPeso(prevTo)}.`);
      }
      if (to && to.lessThan(from)) errors.push(`Row ${n} ends at ${formatPeso(to)}, before it starts at ${formatPeso(from)}.`);
    }
    if (openEnded && !last) errors.push(`Row ${n} has no Pay to. Only the last row is open-ended.`);
    if (!openEnded && last) errors.push(`Leave Pay to empty on the last row, so pay above ${formatPeso(to ?? 0)} still has a bracket.`);
    prevTo = to;

    if (from && (to || openEnded) && employee && employer && ec) {
      rows.push({ from: from.toNumber(), to: to ? to.toNumber() : null, employee, employer, ec: ec.toNumber() });
    }
  });
  return done(errors, rows);
}

export function withholdingRowsFrom(typed: TypedRow[]): Result<WithholdingRow> {
  const errors: string[] = [];
  if (!typed.length) return { errors: ["Add at least one row."] };
  const read = reader(errors);
  const rows: WithholdingRow[] = [];
  let prevFrom: Decimal | null = null;

  typed.forEach((t, i) => {
    const n = i + 1;
    const from = read(n, t.from, "Pay from");
    const fixed = read(n, t.fixed, "the fixed tax");
    const percent = read(n, t.percent, "the percent", PERCENT);
    if (from) {
      if (i === 0 && !from.isZero()) errors.push(`Row 1 starts at ${formatPeso(from)}. Start it at ₱0.00, so every pay amount has a bracket.`);
      if (prevFrom && !from.greaterThan(prevFrom)) {
        errors.push(`Row ${n} starts at ${formatPeso(from)}, which isn't above row ${n - 1}'s ${formatPeso(prevFrom)}.`);
      }
      prevFrom = from;
    }
    if (from && fixed && percent) rows.push({ from: from.toNumber(), fixed: fixed.toNumber(), percent: percent.toNumber() });
  });
  return done(errors, rows);
}

/** The stored rows back as grid rows, for editing. */
export const typedContributionRows = (rows: ContributionRow[]): TypedRow[] =>
  rows.map((r) => ({
    from: String(r.from),
    to: r.to === null ? "" : String(r.to),
    employeeKind: r.employee.kind,
    employee: String(r.employee.value),
    employerKind: r.employer.kind,
    employer: String(r.employer.value),
    ec: String(r.ec),
  }));

export const typedWithholdingRows = (rows: WithholdingRow[]): TypedRow[] =>
  rows.map((r) => ({ from: String(r.from), fixed: String(r.fixed), percent: String(r.percent) }));

// The CSV upload's columns (deductions-and-totals ticket 07). A share is an
// amount, or a percent with a % after it.
export const CSV_COLUMNS = {
  contribution: ["Pay from", "Pay to", "Employee share", "Employer share", "EC"],
  withholding: ["Taxable pay from", "Fixed tax", "Percent over"],
};
type TableShape = keyof typeof CSV_COLUMNS;

/** The template to fill from the circular: just the column headings. */
export const csvTemplate = (shape: TableShape) => `${CSV_COLUMNS[shape].join(",")}\r\n`;

/**
 * Reads an uploaded CSV into the stored rows, after the same checks as the
 * grid. Row numbers in the errors count the rows under the headings.
 */
export function rowsFromCsv(text: string, shape: "contribution"): Result<ContributionRow>;
export function rowsFromCsv(text: string, shape: "withholding"): Result<WithholdingRow>;
export function rowsFromCsv(text: string, shape: TableShape): Result<ContributionRow | WithholdingRow> {
  const [head = [], ...body] = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: "greedy" }).data;
  const columns = CSV_COLUMNS[shape];
  const at = columns.map((c) => head.findIndex((h) => h.trim().toLowerCase() === c.toLowerCase()));
  if (at.includes(-1)) return { errors: [`The file needs these columns: ${columns.join(", ")}. Download the template and fill it in.`] };
  const cells = body.map((r) => at.map((i) => (r[i] ?? "").trim()));

  if (shape === "withholding") {
    return withholdingRowsFrom(cells.map(([from, fixed, percent]) => ({ from, fixed, percent: percent.replace(/%$/, "") })));
  }
  const share = (v: string) => (v.endsWith("%") ? ["percent", v.slice(0, -1)] : ["fixed", v]);
  return contributionRowsFrom(
    cells.map(([from, to, employee, employer, ec]) => {
      const [employeeKind, employeeValue] = share(employee);
      const [employerKind, employerValue] = share(employer);
      return { from, to, employeeKind, employee: employeeValue, employerKind, employer: employerValue, ec };
    }),
  );
}

export const SCANNED_PDF = "This PDF is a scanned image, so its rows can't be read. Upload the table as CSV instead.";
const UNREAD_PDF = "The rows in this PDF couldn't be read. Upload the table as CSV instead.";
const AMOUNT_IN_TEXT = /\d[\d,]*\.\d{2}/g;
const OVER = /(\d+(?:\.\d+)?)%\s*over\s*P\s*([\d,]+(?:\.\d{1,2})?)/g;

/**
 * Reads the BIR withholding table from the text of its PDF, one string per
 * page (deductions-and-totals ticket 08). It takes the SEMI-MONTHLY block,
 * since a cutoff is half a month (PAY-14): the prescribed taxes, then each
 * "+ 15% over P 10,417". No text at all means a scanned PDF. Contribution
 * circulars aren't read: SSS publishes its table as a scan.
 */
export function withholdingRowsFromPdf(pages: string[]): Result<WithholdingRow> {
  if (!pages.join("").trim()) return { errors: [SCANNED_PDF] };
  const block = pages.join("\n").split(/\bSEMI-MONTHLY\b/)[1]?.split(/\n(?:DAILY|WEEKLY|MONTHLY|ANNUAL)\b/)[0];
  const taxes = block?.split(/Withholding\s+Tax/)[1]?.split("+")[0]?.match(AMOUNT_IN_TEXT) ?? [];
  const overs = [...(block?.matchAll(OVER) ?? [])];
  if (!overs.length || taxes.length !== overs.length + 1) return { errors: [UNREAD_PDF] };
  return withholdingRowsFrom([
    { from: "0", fixed: taxes[0] ?? "", percent: "0" },
    ...overs.map(([, percent, from], i) => ({ from, fixed: taxes[i + 1] ?? "", percent })),
  ]);
}

/** The page name of each table: an agency's, or the BIR withholding table. */
/** The BIR tax tables' kinds in `withholding_tables` (PAY-14, PAY-23); the other table kinds are contribution agencies. */
export const TAX_KINDS = { withholding: "semi_monthly", annual_tax: "annual" } as const;
export const taxKindOf = (table: string) => TAX_KINDS[table as keyof typeof TAX_KINDS] ?? null;

export const TABLE_LABELS = { ...Object.fromEntries(AGENCIES.map((a) => [a.key, a.label])), withholding: "Withholding tax", annual_tax: "Annual tax" } as Record<Agency | "withholding" | "annual_tax", string>;

export const shareText = (s: Share) => (s.kind === "fixed" ? formatPeso(s.value) : `${new Decimal(s.value).toString()}%`);

/** A contribution row's pay band: "Up to ₱5,249.99", "₱5,250.00 to ₱5,749.99", "₱34,750.00 and up". */
export const bracketText = (r: ContributionRow) =>
  r.to === null ? `${formatPeso(r.from)} and up` : new Decimal(r.from).isZero() ? `Up to ${formatPeso(r.to)}` : `${formatPeso(r.from)} to ${formatPeso(r.to)}`;

/** A tax row's pay band, which ends where the next row starts, and the tax on it (PAY-14, PAY-23). */
export function taxRowText(rows: WithholdingRow[], i: number) {
  const r = rows[i];
  const next = rows[i + 1];
  const fixed = new Decimal(r.fixed);
  const percent = new Decimal(r.percent);
  return {
    band: next ? (new Decimal(r.from).isZero() ? `Up to ${formatPeso(next.from)}` : `${formatPeso(r.from)} to ${formatPeso(next.from)}`) : `Over ${formatPeso(r.from)}`,
    tax: percent.isZero() ? formatPeso(fixed) : `${fixed.isZero() ? "" : `${formatPeso(fixed)} + `}${percent.toString()}% over ${formatPeso(r.from)}`,
  };
}

/**
 * The period end of the first approved cutoff that used a version, or null.
 * Such a version is locked (the guard trigger enforces it). `on` is the date
 * the cutoff looks its table up on: its period end for withholding tax, its
 * month's first day for contributions (contribution-split ticket 03).
 */
export const firstUse = <T>(version: T, approved: { on: string; end: string }[], inForceOn: (date: string) => T | null) =>
  approved.filter((c) => inForceOn(c.on) === version).map((c) => c.end).sort()[0] ?? null;
