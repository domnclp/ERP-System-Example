import type { AgencyFileRow } from "./agency-files";
import { formAmount, inCell, upper, type Placement } from "./form-placements";
import { sum, type Money } from "./money";

// Pag-IBIG's Membership Savings Remittance Form (MSRF), HQP-TMF-381 V07,
// filled onto Pag-IBIG's own US Letter landscape PDF (PAY-21). Positions are in
// PDF points from the bottom left of its 792 × 612 page, measured from the
// form's own lines. The PDF has no certification or signature block.

export type MsrfRow = AgencyFileRow & {
  employee: { name_extension: string | null };
  /** False for contractual pay on the lists only for a loan: it has no Pag-IBIG, so it's left off. */
  covered: boolean;
  /** The month's SSS and Pag-IBIG base, from the second cutoff's payslip; null when it wasn't saved. */
  contributionBase: Money | null;
};

export type MsrfInput = {
  /** The month's first day, "2026-11-01". */
  month: string;
  /** The Pag-IBIG list's rows, by last name; rows not on the MSRF (`onMsrf`) are left out. */
  rows: MsrfRow[];
  employer: { pagibigNo: string | null; name: string | null; address: string | null; zipCode: string | null; phone: string | null; email: string | null };
};

/**
 * Whether a row of the Pag-IBIG list goes on the MSRF: not contractual pay
 * listed only for a loan, and not a month with no Pag-IBIG share, such as a
 * leaver's final pay in a later month.
 */
export const onMsrf = (r: MsrfRow) => r.covered && !r.sent.pagibig.total.isZero();

/** The MSRF's text size: its rows are under 9 points tall. */
export const MSRF_TEXT_SIZE = 6.5;
const ROWS_PER_PAGE = 12;
const NAME_LENGTH = 20;

const MSRF = {
  // The header's values, after its labels; each line's text baseline.
  headerX: 177,
  employerId: 534,
  name: 525.1,
  address: 516.2,
  contact: 507.3,
  email: 498.5,
  total: 489.6,
  // The 12 rows' bottom edges.
  rowBottoms: [450.04, 441.16, 432.28, 423.4, 414.52, 405.64, 396.73, 387.85, 378.97, 370.09, 361.21, 352.33],
  mid: [51.54, 112.86],
  lastName: [220.16, 266.84],
  firstName: [266.84, 329.51],
  nameExtension: [329.51, 390.83],
  middleName: [390.83, 444.01],
  percov: [444.01, 481.81],
  compensation: [481.81, 539.29],
  // The form puts ER share before EE share.
  er: [539.29, 592.84],
  ee: [592.84, 646],
} as const;

// Names are cut to the form's 20 characters.
const name = (s: string | null | undefined) => upper(s)?.slice(0, NAME_LENGTH).trim() || null;


const header = (item: string, y: number, value: string | null | undefined): Placement[] =>
  value ? [{ item, x: MSRF.headerX, y, text: value, align: "left", maxWidth: 735 - MSRF.headerX - 3 }] : [];

function rowPlacements(r: MsrfRow, n: number, percov: string): Placement[] {
  const y = MSRF.rowBottoms[n - 1]! + 2.2;
  const e = r.employee;
  const pagibig = r.sent.pagibig;
  // MP2 account no., membership program and remarks stay blank: no one has MP2 savings here.
  return [
    ...inCell(`MID no. ${n}`, MSRF.mid, y, e.pagibig_no?.trim(), "center"),
    ...inCell(`last name ${n}`, MSRF.lastName, y, name(e.last_name)),
    ...inCell(`first name ${n}`, MSRF.firstName, y, name(e.first_name)),
    ...inCell(`name extension ${n}`, MSRF.nameExtension, y, name(e.name_extension), "center"),
    ...inCell(`middle name ${n}`, MSRF.middleName, y, name(e.middle_name)),
    ...inCell(`PERCOV ${n}`, MSRF.percov, y, percov, "center"),
    // The month's Pag-IBIG base, or gross pay on payslips saved without it.
    ...inCell(`monthly compensation ${n}`, MSRF.compensation, y, formAmount(r.contributionBase ?? r.gross), "right"),
    // EE share includes what pay couldn't cover, as the Pag-IBIG list shows it (PAY-21).
    ...inCell(`ER share ${n}`, MSRF.er, y, formAmount(pagibig.employer), "right"),
    ...inCell(`EE share ${n}`, MSRF.ee, y, formAmount(pagibig.employee), "right"),
  ];
}

/**
 * The month's MSRF as pages of placements: 12 employees a page, each page
 * with the employer header, and the total remittance on the last page.
 * Boxes with nothing to say are left out.
 */
export function msrfPlacements(input: MsrfInput): Placement[][] {
  const rows = input.rows.filter(onMsrf);
  const percov = input.month.slice(0, 4) + input.month.slice(5, 7);
  const { employer } = input;
  const address = [employer.address?.trim(), employer.zipCode?.trim()].filter(Boolean).join(" ");

  const top: Placement[] = [
    ...header("employer ID no.", MSRF.employerId, employer.pagibigNo?.trim()),
    ...header("employer name", MSRF.name, upper(employer.name)),
    ...header("employer address", MSRF.address, upper(address)),
    ...header("contact number", MSRF.contact, employer.phone?.trim()),
    ...header("email address", MSRF.email, employer.email?.trim()),
  ];

  const pages: MsrfRow[][] = [];
  for (let i = 0; i < rows.length; i += ROWS_PER_PAGE) pages.push(rows.slice(i, i + ROWS_PER_PAGE));
  if (!pages.length) pages.push([]);

  return pages.map((page, i) => [
    ...top,
    ...page.flatMap((r, j) => rowPlacements(r, j + 1, percov)),
    ...(i === pages.length - 1 ? header("total remittance", MSRF.total, formAmount(sum(rows.map((r) => r.sent.pagibig.total)))) : []),
  ]);
}
