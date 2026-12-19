import type Decimal from "decimal.js";
import { cellLines, cells, cellText, digits, formAmount, inCell, mmDdYyyy, tinCells, upper, type Cell, type Placement } from "./form-placements";
import { peso, sum } from "./money";

// The Annual information return (BIR 1604-C, January 2018 ENCS), filled onto
// BIR's own one-page folio PDF (PAY-21). Positions are in PDF points from the
// bottom left of its 612 × 936 page, measured once from the form's cells.
// Part I's boxes are rows of cells, one character each; Part II is a table.
// Item names start with the form's item number, or Part II's month.

export type AnnualReturnFormInput = {
  year: number;
  /** Each month's 1601-C item 25, January to December. */
  withheld: Decimal[];
  /** Each month's recorded BIR filing, January to December; null when none is recorded. */
  filed: ({ filedOn: string; referenceNo: string } | null)[];
  /** December 16–31's pay day when the year-end tax adjustment refunded anyone (PAY-23); null when it refunded nobody. */
  refundedOn: string | null;
  employer: { tin: string | null; rdoCode: string | null; name: string | null; address: string | null; zipCode: string | null; phone: string | null; email: string | null };
  /** The BIR 2316 signer, printed on the declaration; the signature stays blank. */
  signer: { name: string | null; title: string | null };
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// Text sits this far up from a row's bottom edge, level in its cells.
const UP = 4.5;

// The full-width rows' cell edges, 40 cells from the left margin to the right.
const ROW = [22.6, 40.8, 55, 69.4, 83.6, 97.8, 112, 126, 140.1, 154.1, 168, 182.4, 196.5, 210.4, 224.2, 238.2, 251.9, 265.9, 279.6, 294, 308, 321.8, 335.7, 350.1, 365.1, 379, 392.8, 407.2, 421, 435, 448.9, 462.7, 476.6, 490.4, 504.4, 518.2, 532, 547, 561.7, 576.6, 592];
const from = (x: number) => ROW.slice(ROW.indexOf(x));
const to = (x: number) => ROW.slice(0, ROW.indexOf(x) + 1);

// An "X" centred in a tick box: its baseline sits below the box's centre.
const tick = (item: string, x: number, centreY: number): Placement => ({ item, x, y: centreY - 2.9, text: "X", align: "center" });

const P = {
  // Item 1: the year's last two digits, after the printed "20".
  year: { edges: [171.7, 190.1, 208.5], y: 805.2 },
  // Item 4: 3, 3 and 3 digits, each group followed by the form's printed slash, then the 5-digit branch code.
  tin: [
    [238.2, 251.9, 265.9, 279.6],
    [294.1, 308, 321.8, 335.7],
    [350.1, 365.1, 379, 392.9],
    [407.2, 421, 435, 448.9, 462.7, 476.6],
  ],
  rdoCode: [547, 561.7, 576.6, 592],
  tinY: 764.1 + UP,
  // Items 6 to 7A: each row's cells and bottom edge.
  name: { edges: ROW, y: 732.1 },
  address: [
    { edges: ROW, y: 699.9 },
    { edges: to(462.7), y: 679.4 },
  ],
  zipCode: { edges: from(532), y: 679.4 },
  // Items 8 and 8A: the Private and No boxes' centres.
  private: { x: 184.2, y: 671.5 },
  topAgentNo: { x: 549.5, y: 671.4 },
  // Items 9 and 10 share a row: 11 cells for the number, then the email's.
  contact: { edges: [22.6, 38.9, 53.3, 67.7, 82.1, 96.5, 110.8, 125.1, 139.2, 153.4, 168, 182.4], y: 629.1 },
  email: { edges: from(182.4), y: 629.1 },
  // Item 11: the Yes and No boxes' centres; 11A: MM, DD and YYYY cells.
  refundYes: { x: 219.9, y: 614.4 },
  refundNo: { x: 266.3, y: 614.4 },
  refundDate: { edges: [476.6, 490.4, 504.4, 518.2, 532, 547, 561.7, 576.6, 592], y: 609.1 },
  // Part II: each month's row bottom, January to December, then TOTAL.
  remittedRows: [534.9, 521.3, 507.9, 494.5, 481, 467.6, 454.1, 440.7, 427.3, 413.8, 400.4, 386.9, 373.4],
  date: [97.5, 225.1] as Cell,
  reference: [351.1, 475.1] as Cell,
  withheld: [475.1, 592.5] as Cell,
  // Continuation of Part II: the same rows lower down.
  continuedRows: [330.8, 317.3, 303.9, 290.4, 277, 263.5, 250.1, 236.7, 223.2, 209.8, 196.3, 182.8, 169.5],
  adjustment: [97.5, 262.4] as Cell,
  penalties: [262.4, 427.2] as Cell,
  remitted: [427.2, 592.2] as Cell,
  // The table's text sits this far up from a row's bottom edge.
  rowUp: 4,
  // The declaration's "For Non-Individual" box: the printed name over its signature line.
  signer: { x: 451, y: 86.5, w: 270 },
} as const;

// A date as the form writes it, MM/DD/YYYY.
const slashed = (iso: string) => mmDdYyyy(iso).replaceAll("-", "/");

/** The year's 1604-C as one page of placements. Items 2, 3, 12 and 13, the drawee bank and the signatures stay blank. */
export function annualReturnPlacements(f: AnnualReturnFormInput): Placement[] {
  const { employer } = f;
  // The first of the Employer page's phone numbers, digits only.
  const phone = digits(employer.phone?.split(/[,;/]/)[0]);
  const signer = upper([f.signer.name, f.signer.title].filter(Boolean).join(", "));
  const zero = formAmount(peso(0));
  const total = sum(f.withheld);

  const rows = MONTHS.flatMap((month, i) => {
    const y = P.remittedRows[i]! + P.rowUp;
    const below = P.continuedRows[i]! + P.rowUp;
    const filed = f.filed[i];
    // Taxes withheld are the month's 1601-C item 25. The ₱0 adjustment and penalties match the 1601-C's, so the total remitted equals it.
    const amount = formAmount(f.withheld[i]!);
    return [
      ...(filed ? [...inCell(`${month} date`, P.date, y, slashed(filed.filedOn), "center"), ...inCell(`${month} reference`, P.reference, y, filed.referenceNo, "center")] : []),
      ...inCell(`${month} withheld`, P.withheld, y, amount, "right"),
      ...inCell(`${month} adjustment`, P.adjustment, below, zero, "right"),
      ...inCell(`${month} penalties`, P.penalties, below, zero, "right"),
      ...inCell(`${month} remitted`, P.remitted, below, amount, "right"),
    ];
  });

  return [
    ...cells("1 year", P.year.edges, P.year.y, String(f.year).slice(2)),
    ...tinCells("4 TIN", P.tin, P.tinY, employer.tin),
    // RDO codes are written with three digits: 46 is 046.
    ...cells("5 RDO code", P.rdoCode, P.tinY, employer.rdoCode?.trim().padStart(3, "0") ?? ""),
    ...cellText("6 name", P.name.edges, P.name.y + UP, upper(employer.name)),
    ...cellLines("7 address", P.address.map((r) => ({ edges: r.edges, y: r.y + UP })), upper(employer.address)),
    ...cells("7A ZIP code", P.zipCode.edges, P.zipCode.y + UP, employer.zipCode?.trim() ?? ""),
    tick("8 private", P.private.x, P.private.y),
    tick("8A no", P.topAgentNo.x, P.topAgentNo.y),
    ...cells("9 contact number", P.contact.edges, P.contact.y + UP, phone),
    // The form asks for capitals throughout.
    ...cellText("10 email", P.email.edges, P.email.y + UP, upper(employer.email)),
    ...(f.refundedOn
      ? [tick("11 yes", P.refundYes.x, P.refundYes.y), ...cells("11A date", P.refundDate.edges, P.refundDate.y + UP, digits(mmDdYyyy(f.refundedOn)))]
      : [tick("11 no", P.refundNo.x, P.refundNo.y)]),
    ...rows,
    ...inCell("total withheld", P.withheld, P.remittedRows[12] + P.rowUp, formAmount(total), "right"),
    ...inCell("total adjustment", P.adjustment, P.continuedRows[12] + P.rowUp, zero, "right"),
    ...inCell("total penalties", P.penalties, P.continuedRows[12] + P.rowUp, zero, "right"),
    ...inCell("total remitted", P.remitted, P.continuedRows[12] + P.rowUp, formAmount(total), "right"),
    ...(signer ? [{ item: "signer", x: P.signer.x, y: P.signer.y, text: signer, align: "center" as const, maxWidth: P.signer.w }] : []),
  ];
}
