import type Decimal from "decimal.js";
import { cellLines, cells, cellText, digits, tinCells, upper, type Placement } from "./form-placements";
import type { ReturnItem } from "./withholding-return";

// The Monthly withholding return (BIR 1601-C, January 2018 ENCS), filled onto
// BIR's own two-page folio PDF (PAY-21). Positions are in PDF points from the
// bottom left of its 612 × 936 pages, measured once from the form's cells.
// Every box is a row of cells, one character each. Item names start with the
// form's item number.

export type WithholdingReturnFormInput = {
  /** The month's first day, "2026-11-01". */
  month: string;
  /** The BIR 1601-C tab's items 14 to 36, unchanged. */
  items: ReturnItem[];
  employer: { tin: string | null; rdoCode: string | null; name: string | null; address: string | null; zipCode: string | null; phone: string | null; email: string | null };
  /** The BIR 2316 signer, printed on the declaration; the signature stays blank. */
  signer: { name: string | null; title: string | null };
};

// Text sits this far up from a row's bottom edge, level in its cells.
const UP = 4.5;

// The full-width rows' cell edges, 40 cells from the left margin to the right.
const ROW = [18.4, 32.5, 46.8, 61.2, 75.5, 89.8, 104.2, 118.4, 132.8, 147.2, 161.4, 175.7, 190.1, 204.4, 218.7, 233.1, 247.4, 261.6, 276, 290.5, 304.7, 319, 333.4, 347.8, 362.1, 376.4, 390.8, 405.2, 419.5, 433.9, 448.1, 462.5, 476.9, 491.1, 505.4, 519.7, 534.1, 549.1, 564.2, 579.4, 593.7];
const from = (x: number) => ROW.slice(ROW.indexOf(x));
const to = (x: number) => ROW.slice(0, ROW.indexOf(x) + 1);

const P1 = {
  // Item 1: MM and YYYY.
  month: [46.5, 60.7, 75],
  year: [75, 89.3, 103.6, 118, 132.2],
  monthY: 808.8 + 6,
  // Item 3: the Yes and No boxes' centres.
  withheldYes: { x: 311.3, y: 815 },
  withheldNo: { x: 351.9, y: 815.6 },
  // Item 6: 3, 3 and 3 digits, each group followed by the form's printed slash, then the 5-digit branch code.
  tin: [ROW.slice(15, 19), ROW.slice(19, 23), ROW.slice(23, 27), ROW.slice(27, 33)],
  tinY: 778.5 + UP,
  rdoCode: from(549.1),
  // Items 8 to 12: each row's cells and bottom edge.
  name: { edges: ROW, y: 752.1 },
  address: [
    { edges: ROW, y: 725.9 },
    { edges: to(462.5), y: 709.9 },
  ],
  zipCode: { edges: from(534.1), y: 709.9 },
  contact: { edges: from(104.2).slice(0, 13), y: 691.7 + 1.5 },
  private: { x: 454.2, y: 697.4 },
  email: { edges: from(104.2), y: 675.7 },
  // Items 14 to 36: each row's bottom edge, top to bottom.
  itemBottoms: [626.6, 600.9, 585, 569.1, 553.2, 537.2, 521.2, 505.3, 489.3, 473.3, 457.4, 441.4, 425.5, 409.5, 393.6, 377.7, 361, 345, 329.2, 313.3, 297.3, 281.3, 265.3],
  // 11 peso cells (the taller ticks are the thousands), the printed decimal point, then 2 centavo cells.
  pesos: from(390.8).slice(0, 12),
  centavos: from(564.2),
  // The declaration's "For Non-Individual" box: the printed name over its caption.
  signer: { x: 449.3, y: 217.5, w: 280 },
} as const;

const P2 = {
  // Page 2's TIN cells, 3, 3, 3 and 5 split by thicker ticks, and the name's 26 cells after it.
  tin: [
    [17.6, 31.9, 46.2, 60.5],
    [60.5, 74.9, 89.2, 103.6],
    [103.6, 118, 132.4, 146.8],
    [146.8, 161.1, 175.4, 189.8, 204.2, 218.4],
  ],
  name: [218.4, 232.8, 247.2, 261.4, 275.8, 290.2, 304.6, 318.9, 333.2, 347.6, 361.9, 376.2, 390.5, 405, 419.2, 433.6, 447.9, 462.2, 476.6, 490.9, 505.2, 519.6, 533.9, 549, 564.1, 579.1, 593.4],
  y: 828.1 + UP,
} as const;

// An amount in its row's cells: the pesos right-aligned before the printed decimal point, then the centavos. ₱0 prints.
// A negative amount keeps its minus sign in the cell before its digits; the accountant corrects it by hand (PAY-21).
function amount(item: string, y: number, v: Decimal): Placement[] {
  const [pesos, centavos] = v.toFixed(2).split(".") as [string, string];
  return [...cells(item, P1.pesos, y, pesos, "right"), ...cells(item, P1.centavos, y, centavos)];
}

/** The month's 1601-C as its two pages of placements. Schedule I, Part III and the boxes nobody here uses stay blank. */
export function withholdingReturnPlacements(f: WithholdingReturnFormInput): [Placement[], Placement[]] {
  const { employer } = f;
  const name = upper(employer.name);
  const withheld = f.items.find((i) => i.no === 25)?.amount;
  // The first of the Employer page's phone numbers, digits only.
  const phone = digits(employer.phone?.split(/[,;/]/)[0]);
  const signer = upper([f.signer.name, f.signer.title].filter(Boolean).join(", "));
  const page1: Placement[] = [
    ...cells("1 month", P1.month, P1.monthY, f.month.slice(5, 7)),
    ...cells("1 month", P1.year, P1.monthY, f.month.slice(0, 4)),
    ...(withheld && !withheld.isZero() ? [{ item: "3 yes", ...P1.withheldYes, text: "X", align: "center" as const }] : [{ item: "3 no", ...P1.withheldNo, text: "X", align: "center" as const }]),
    ...tinCells("6 TIN", P1.tin, P1.tinY, employer.tin),
    // RDO codes are written with three digits: 46 is 046.
    ...cells("7 RDO code", P1.rdoCode, P1.tinY, employer.rdoCode?.trim().padStart(3, "0") ?? ""),
    ...cellText("8 name", P1.name.edges, P1.name.y + UP, name),
    // Item 9: the address over its two rows.
    ...cellLines("9 address", P1.address.map((r) => ({ edges: r.edges, y: r.y + UP })), upper(employer.address)),
    ...cells("9A ZIP code", P1.zipCode.edges, P1.zipCode.y + UP, employer.zipCode?.trim() ?? ""),
    ...cells("10 contact number", P1.contact.edges, P1.contact.y + UP, phone),
    { item: "11 private", ...P1.private, text: "X", align: "center" },
    // The form asks for capitals throughout.
    ...cellText("12 email", P1.email.edges, P1.email.y + UP, upper(employer.email)),
    ...f.items.flatMap((i) => amount(String(i.no), P1.itemBottoms[i.no - 14]! + UP, i.amount)),
    ...(signer ? [{ item: "signer", x: P1.signer.x, y: P1.signer.y, text: signer, align: "center" as const, maxWidth: P1.signer.w }] : []),
  ];
  const page2: Placement[] = [...tinCells("TIN", P2.tin, P2.y, employer.tin), ...cellText("name", P2.name, P2.y, name)];
  return [page1, page2];
}
