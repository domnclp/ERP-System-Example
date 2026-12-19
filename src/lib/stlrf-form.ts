import type { LoanPayment } from "./contributions";
import { formAmount, inCell, upper, type Placement } from "./form-placements";
import { GOVERNMENT_LOAN_KINDS, type GovernmentLoanKind } from "./government-loans";
import { sum } from "./money";

// Pag-IBIG's Short-Term Loan Remittance Form (STLRF), HQP-TMF-382 V06,
// filled onto Pag-IBIG's own US Letter landscape PDF (PAY-21). Positions are in
// PDF points from the bottom left of its 792 × 612 page, measured from the
// form's own lines. The form has one loan type a page, its total in the
// header, and no page totals, certification or signature block.

export type StlrfLoan = LoanPayment & { applicationNo: string | null };

export type StlrfRow = {
  employee: { last_name: string; first_name: string; middle_name: string | null; name_extension: string | null; pagibig_no: string | null };
  /** The month's government loan payments, one per loan; only Pag-IBIG loans with an amount taken go on the form. */
  loans: StlrfLoan[];
};

export type StlrfInput = {
  /** The Pag-IBIG list's rows, by last name. */
  rows: StlrfRow[];
  employer: { pagibigNo: string | null; name: string | null; address: string | null; zipCode: string | null; phone: string | null; email: string | null };
};

/** Whether a loan payment goes on the STLRF: a Pag-IBIG loan, and an amount taken from pay. What wasn't taken stays on the list only. */
export const onStlrf = (l: { kind: GovernmentLoanKind; taken: LoanPayment["taken"] }) => GOVERNMENT_LOAN_KINDS[l.kind].agency === "pagibig" && l.taken.gt(0);

// The loan types as the form's guide names them.
const LOAN_TYPE: Partial<Record<GovernmentLoanKind, string>> = {
  pagibig_multi_purpose: "MULTI-PURPOSE LOAN (MPL)",
  pagibig_calamity: "CALAMITY LOAN (CAL)",
};

export const STLRF_TEXT_SIZE = 7;
const ROWS_PER_PAGE = 14;
// Helvetica's capital height, to centre text in a row.
const CAP_HEIGHT = 0.72 * STLRF_TEXT_SIZE;
const LINE = 0.72;

const STLRF = {
  // The header's values, in the column after its labels; each line's text baseline.
  headerX: 196.82,
  headerRight: 733.56,
  employerId: 533.04,
  name: 523.08,
  address: 513.12,
  contact: 503.14,
  email: 493.18,
  loanType: 483.22,
  total: 473.26,
  // The lines under the column headings and under each of the 14 rows (their lower edge).
  rowLines: [447.82, 437.86, 427.9, 417.94, 407.98, 400.06, 390.07, 380.11, 370.15, 360.19, 350.23, 340.27, 330.31, 320.35, 310.39],
  mid: [51.48, 122.64],
  applicationNo: [122.64, 193.82],
  lastName: [193.82, 291.17],
  firstName: [291.17, 390.65],
  nameExtension: [390.65, 448.51],
  middleName: [448.51, 519.67],
  amount: [519.67, 603.1],
} as const;

// Capitals with Ñ as N, as the form's guide asks.
const name = (s: string | null | undefined) => upper(s)?.replaceAll("Ñ", "N") ?? null;
// The guide's name extension has no period: JR, III.
const extension = (s: string | null | undefined) => name(s)?.replaceAll(".", "").trim() || null;

// The guide asks for the employer ID and MID number as 12 digits, without hyphens or spaces.
const digits = (s: string | null | undefined) => s?.replace(/[\s-]/g, "") || null;

const header = (item: string, y: number, value: string | null | undefined): Placement[] =>
  value ? [{ item, x: STLRF.headerX, y, text: value, align: "left", maxWidth: STLRF.headerRight - STLRF.headerX }] : [];

type Line = { employee: StlrfRow["employee"]; loan: StlrfLoan };

function rowPlacements({ employee: e, loan }: Line, n: number): Placement[] {
  const top = STLRF.rowLines[n - 1]!;
  const bottom = STLRF.rowLines[n]! + LINE;
  const y = bottom + (top - bottom - CAP_HEIGHT) / 2;
  // Remarks stay blank.
  return [
    ...inCell(`MID no. ${n}`, STLRF.mid, y, digits(e.pagibig_no), "center"),
    ...inCell(`application no. ${n}`, STLRF.applicationNo, y, loan.applicationNo?.trim(), "center"),
    ...inCell(`last name ${n}`, STLRF.lastName, y, name(e.last_name)),
    ...inCell(`first name ${n}`, STLRF.firstName, y, name(e.first_name)),
    ...inCell(`name extension ${n}`, STLRF.nameExtension, y, extension(e.name_extension), "center"),
    ...inCell(`middle name ${n}`, STLRF.middleName, y, name(e.middle_name)),
    ...inCell(`amount ${n}`, STLRF.amount, y, formAmount(loan.taken), "right"),
  ];
}

/**
 * The month's STLRF as pages of placements: one set of pages for each
 * Pag-IBIG loan kind with an amount taken, each loan on its own row, 14 a
 * page. Every page has the employer header, the set's loan type and its
 * total. Boxes with nothing to say are left out. No Pag-IBIG loan payments
 * gives no pages.
 */
export function stlrfPlacements(input: StlrfInput): Placement[][] {
  const { employer } = input;
  const address = [employer.address?.trim(), employer.zipCode?.trim()].filter(Boolean).join(" ");
  const top: Placement[] = [
    ...header("employer ID no.", STLRF.employerId, digits(employer.pagibigNo)),
    ...header("employer name", STLRF.name, upper(employer.name)),
    ...header("employer address", STLRF.address, upper(address)),
    ...header("contact number", STLRF.contact, employer.phone?.trim()),
    ...header("email address", STLRF.email, employer.email?.trim()),
  ];

  return (Object.keys(LOAN_TYPE) as GovernmentLoanKind[]).flatMap((kind) => {
    const lines: Line[] = input.rows.flatMap((r) => r.loans.filter((l) => l.kind === kind && onStlrf(l)).map((loan) => ({ employee: r.employee, loan })));
    if (!lines.length) return [];
    const set = [
      ...top,
      ...header("loan type", STLRF.loanType, LOAN_TYPE[kind]),
      ...header("total amount", STLRF.total, formAmount(sum(lines.map((l) => l.loan.taken)))),
    ];
    const pages: Placement[][] = [];
    for (let i = 0; i < lines.length; i += ROWS_PER_PAGE) pages.push([...set, ...lines.slice(i, i + ROWS_PER_PAGE).flatMap((l, j) => rowPlacements(l, j + 1))]);
    return pages;
  });
}
