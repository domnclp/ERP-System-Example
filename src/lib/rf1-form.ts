import type Decimal from "decimal.js";
import { eprsStatus, philhealthSalary, type AgencyFileRow } from "./agency-files";
import { comb, digits, formAmount, inCell, mmDdYyyy, onLine, upper, type Cell, type Placement } from "./form-placements";
import { sum } from "./money";

// PhilHealth's Employer's Remittance Report (RF-1), revised February 2014,
// filled onto PhilHealth's own A4 landscape PDF (PAY-21). Positions are in PDF
// points from the bottom left of its 842 × 595 page, measured from the form's
// own lines. Item names start with the form's box number.

export type Rf1Row = AgencyFileRow & {
  employee: { name_extension: string | null };
  sex: "female" | "male" | null;
  /** False for contractual pay on the lists only for a loan: it has no PhilHealth, so it's left off. */
  covered: boolean;
};

export type Rf1Input = {
  /** The month's first day, "2026-11-01". */
  month: string;
  /** The PhilHealth list's rows, by last name; rows that aren't covered are left out. */
  rows: Rf1Row[];
  employer: { philhealthNo: string | null; tin: string | null; name: string | null; address: string | null; zipCode: string | null; phone: string | null; email: string | null };
  /** The Employer page's Prepared by. */
  preparedBy: string | null;
  /** The BIR 2316 signer, printed on the certification; the signature stays blank. */
  signer: { name: string | null; title: string | null };
  /** The recorded remittance; null leaves the payment details blank. */
  remitted: { paidOn: string; referenceNo: string } | null;
};

const ROWS_PER_PAGE = 10;

const RF1 = {
  // Box 1: 12-digit PhilHealth number as 2, 9 and 1 digit cells; the TIN as 3, 3 and 3.
  philhealthNo: [[159.6, 176.05, 192.5], [199.6, 216.1, 232.55, 249.05, 265.55, 282.05, 298.5, 315, 331.5, 348], [355, 371.5]],
  philhealthNoY: 489,
  tin: [[159.6, 176.05, 192.5, 209], [216.1, 232.6, 249.1, 265.6], [272.6, 289.1, 305.6, 322.1]],
  tinY: 475.6,
  // Box 2: written on the form's blank lines.
  name: { x: 200, y: 457.6, w: 320 },
  address: { x: 205, y: 445.6, w: 316 },
  phone: { x: 143, y: 421.6, w: 145 },
  email: { x: 361, y: 421.6, w: 160 },
  // Boxes 3 and 4: the tick boxes' centres.
  private: { x: 554.9, y: 441.4 },
  regular: { x: 623.3, y: 441.4 },
  // Box 5.
  period: { x: 766.2, y: 443 },
  // Boxes 6 to 11, the employee rows: each row's bottom edge.
  rowBottoms: [346.9, 327.1, 307.2, 287.4, 267.6, 247.7, 227.9, 208.0, 188.2, 168.3],
  pin: [[47.8, 59.7, 71.6], [74.6, 86.5, 98.4, 110.3, 122.2, 134.1, 146, 157.9, 169.8, 181.7], [184.7, 196.6]],
  lastName: [196.6, 287.3],
  firstName: [287.3, 378],
  nameExtension: [378, 408.4],
  middleName: [408.4, 499.1],
  birthDate: [[499.1, 518.9], [518.9, 538.8], [538.8, 572.8]],
  sex: [572.8, 600],
  salary: [600, 646.2],
  ps: [646.2, 677.4],
  es: [677.4, 708.5],
  status: [708.5, 728.4],
  effectivity: [[728.4, 748.2], [748.2, 768.1], [768.1, 805.4]],
  // Box 12: the page's employee count, on its blank line.
  employees: { x: 74.6, y: 145 },
  // Box 13: the summary's one row.
  summaryY: 108.5,
  summary: { period: [112.6, 190.1], amount: [190.1, 266.6], receipt: [266.6, 351.7], date: [351.7, 427.1], employees: [427.1, 499.2] },
  // Box 14: the subtotal's PS and ES, then PS + ES; the grand total's PS and ES.
  subtotalY: 153.8,
  subtotalSumY: 131.3,
  grandTotalY: 108.7,
  totalPs: [646.3, 677.3],
  totalEs: [677.3, 708.7],
  totalSum: [646.3, 708.7],
  // Box 15 and 16: printed names over the signature lines.
  preparedBy: { x: 757, y: 149.2, w: 84 },
  signerName: { x: 232.1, y: 70, w: 170 },
  signerTitle: { x: 462.2, y: 70, w: 155 },
} as const;

const amount = (item: string, cell: Cell, y: number, value: Decimal, always = false) =>
  value.isZero() && !always ? [] : inCell(item, cell, y, formAmount(value), "right");

// A number split over groups of cells, one digit each; a number of the wrong length is left out.
function groups(item: string, cells: readonly (readonly number[])[], y: number, value: string): Placement[] {
  const lengths = cells.map((c) => c.length - 1);
  if (value.length !== lengths.reduce((a, b) => a + b, 0)) return [];
  let at = 0;
  return cells.flatMap((edges, i) => comb(item, edges, y, value.slice(at, (at += lengths[i]!))));
}

// A date as the form's mm, dd and yyyy cells.
const dateCells = (item: string, cells: readonly Cell[], y: number, iso: string | null) =>
  iso ? [iso.slice(5, 7), iso.slice(8, 10), iso.slice(0, 4)].flatMap((part, i) => inCell(item, cells[i]!, y, part, "center")) : [];

function rowPlacements(r: Rf1Row, n: number, month: string): Placement[] {
  const y = RF1.rowBottoms[n - 1]! + 7;
  const e = r.employee;
  const pin = digits(e.philhealth_no);
  // Name, birth date and sex only for an employee with no PIN yet.
  const noPin = pin.length !== 12;
  const { status, effective } = eprsStatus(r, month);
  const ph = r.sent.philhealth;
  return [
    ...(noPin
      ? [
          ...inCell(`7 last name ${n}`, RF1.lastName, y, upper(e.last_name)),
          ...inCell(`7 first name ${n}`, RF1.firstName, y, upper(e.first_name)),
          ...inCell(`7 name extension ${n}`, RF1.nameExtension, y, upper(e.name_extension), "center"),
          ...inCell(`7 middle name ${n}`, RF1.middleName, y, upper(e.middle_name)),
          ...dateCells(`8 birth date ${n}`, RF1.birthDate, y, e.birth_date),
          ...inCell(`8 sex ${n}`, RF1.sex, y, r.sex === "female" ? "F" : r.sex === "male" ? "M" : null, "center"),
        ]
      : groups(`6 PIN ${n}`, RF1.pin, y, pin)),
    ...amount(`9 salary ${n}`, RF1.salary, y, philhealthSalary(r)),
    // PS includes what pay couldn't cover, as the PhilHealth list shows it (PAY-21).
    ...amount(`10 PS ${n}`, RF1.ps, y, ph.employee),
    ...amount(`10 ES ${n}`, RF1.es, y, ph.employer),
    // The EPRS rule (PAY-22); an active employee has no status.
    ...(status === "A" ? [] : [...inCell(`11 status ${n}`, RF1.status, y, status, "center"), ...dateCells(`11 effectivity ${n}`, RF1.effectivity, y, effective)]),
  ];
}

/**
 * The month's RF-1 as pages of placements: 10 employees a page, each page with
 * its employee count and subtotal, and the grand total on the last page.
 * Boxes with nothing to say are left out.
 */
export function rf1Placements(input: Rf1Input): Placement[][] {
  const f = { ...input, rows: input.rows.filter((r) => r.covered) };
  const period = `${f.month.slice(5, 7)}-${f.month.slice(0, 4)}`;
  const tin = digits(f.employer.tin).slice(0, 9);
  const address = [f.employer.address?.trim(), f.employer.zipCode?.trim()].filter(Boolean).join(" ");
  const total = (rows: Rf1Row[], part: "employee" | "employer" | "total") => sum(rows.map((r) => r.sent.philhealth[part]));

  const header: Placement[] = [
    ...groups("1 PhilHealth no.", RF1.philhealthNo, RF1.philhealthNoY, digits(f.employer.philhealthNo)),
    ...groups("1 TIN", RF1.tin, RF1.tinY, tin),
    ...onLine("2 name", RF1.name, upper(f.employer.name)),
    ...onLine("2 address", RF1.address, upper(address)),
    ...onLine("2 phone", RF1.phone, f.employer.phone?.trim()),
    ...onLine("2 email", RF1.email, f.employer.email?.trim()),
    { item: "3 private", ...RF1.private, text: "X", align: "center" },
    { item: "4 regular", ...RF1.regular, text: "X", align: "center" },
    { item: "5 period", ...RF1.period, text: period, align: "center" },
    // The summary: the payment details only once the remittance is recorded.
    ...inCell("13 period", RF1.summary.period, RF1.summaryY, period, "center"),
    ...(f.remitted
      ? [
          // The amount paid is the list's total (PAY-21).
          ...inCell("13 remitted amount", RF1.summary.amount, RF1.summaryY, formAmount(total(f.rows, "total")), "center"),
          ...inCell("13 receipt", RF1.summary.receipt, RF1.summaryY, f.remitted.referenceNo, "center"),
          ...inCell("13 transaction date", RF1.summary.date, RF1.summaryY, mmDdYyyy(f.remitted.paidOn), "center"),
        ]
      : []),
    ...inCell("13 employees", RF1.summary.employees, RF1.summaryY, String(f.rows.length), "center"),
    ...onLine("15 prepared by", RF1.preparedBy, upper(f.preparedBy), "center"),
    ...onLine("16 name", RF1.signerName, upper(f.signer.name), "center"),
    ...onLine("16 title", RF1.signerTitle, upper(f.signer.title), "center"),
  ];

  const pages: Rf1Row[][] = [];
  for (let i = 0; i < f.rows.length; i += ROWS_PER_PAGE) pages.push(f.rows.slice(i, i + ROWS_PER_PAGE));
  if (!pages.length) pages.push([]);

  return pages.map((rows, i) => [
    ...header,
    ...rows.flatMap((r, j) => rowPlacements(r, j + 1, f.month)),
    { item: "12 employees", ...RF1.employees, text: String(rows.length), align: "center" as const },
    ...amount("14 subtotal PS", RF1.totalPs, RF1.subtotalY, total(rows, "employee"), true),
    ...amount("14 subtotal ES", RF1.totalEs, RF1.subtotalY, total(rows, "employer"), true),
    ...amount("14 subtotal", RF1.totalSum, RF1.subtotalSumY, total(rows, "total"), true),
    ...(i === pages.length - 1
      ? [...amount("14 grand total PS", RF1.totalPs, RF1.grandTotalY, total(f.rows, "employee"), true), ...amount("14 grand total ES", RF1.totalEs, RF1.grandTotalY, total(f.rows, "employer"), true)]
      : []),
  ]);
}
