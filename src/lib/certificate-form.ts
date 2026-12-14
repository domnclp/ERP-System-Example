import type Decimal from "decimal.js";
import { formatPeso } from "./money";
import { certificateLines, type CertificatePage } from "./pdf/reports";

// BIR Form 2316, September 2021 (ENCS), filled onto BIR's own one-page PDF
// (PAY-21). Positions are in PDF points from the bottom left of its 612 × 936
// page, measured once from the form's own boxes. Another version of the form
// needs measuring again.

/** Text to draw at a point: left-aligned from x, right-aligned to x, or centred on x. */
export type Placement = { item: string; x: number; y: number; text: string; align: "left" | "right" | "center"; maxWidth?: number };

export type CertificateFormInput = {
  year: number;
  /** The worksheet's figures and Part I details, the same ones the worksheets print. */
  page: CertificatePage;
  hireDate: string | null;
  separatedOn: string | null;
  contactNumber: string | null;
  employer: { name: string | null; tin: string | null; address: string | null; zipCode: string | null };
  /** Printed under the employer's signature line; the signature stays blank. */
  signer: { name: string | null; title: string | null };
  /** A leaver's final pay day (PAY-26), printed as the employer's Date Signed. */
  dated: string | null;
};

type Box = { x: number; y: number; w: number };
// A box split into one cell per character: its cells' edges, left to right.
type Comb = { edges: readonly number[]; y: number };

const BASELINE = 4.5; // up from a box's bottom edge, for 8 pt text in a 15 pt box
const PAD = 3;

const RIGHT_AMOUNT = (y: number): Box => ({ x: 483.8, y, w: 101.7 }); // Part IV-B
const LEFT_AMOUNT = (y: number): Box => ({ x: 207.4, y, w: 101.8 }); // Part IV-A
const TIN = (y: number): Comb[] => [
  { edges: [86.2, 98.8, 111.6, 124.1], y },
  { edges: [135.9, 148.44, 161.24, 173.8], y },
  { edges: [185.6, 198.12, 210.91, 223.5], y },
  { edges: [235.2, 249.01, 263.51, 278.83, 293.06, 306.1], y },
];

export const FORM_BOXES = {
  year: { edges: [124.78, 141.91, 159.98, 178.06, 195.67], y: 826.6 },
  from: { edges: [386.8, 403.92, 421.74, 440.03, 456.6], y: 826.6 },
  to: { edges: [512.4, 529.51, 547.36, 565.68, 582.4], y: 826.6 },
  employeeTin: TIN(798.2),
  employeeName: { x: 42.2, y: 772.5, w: 211.4 },
  address: { x: 42.6, y: 744.6, w: 211.0 },
  birthMonthDay: { edges: [46.9, 59.22, 72.07, 85.25, 97.2], y: 667.3 },
  birthYear: { edges: [97.2, 109.57, 122.41, 135.6, 147.5], y: 667.3 },
  contact: { edges: [167.2, 180.3, 193.39, 205.9, 219.32, 232.9, 244.93, 257.25, 269.96, 282.3, 295.84, 309.4], y: 666.9 },
  9: { x: 209.9, y: 648.9, w: 98.7 },
  10: { x: 209.9, y: 630.4, w: 98.7 },
  minimumWageEarner: { x: 47.7, y: 613.6, w: 13.7 },
  employerTin: TIN(585.7),
  employerName: { x: 42.2, y: 560.0, w: 266.1 },
  employerAddress: { x: 42.6, y: 533.9, w: 211.0 },
  employerZip: { edges: [259.3, 270.88, 283.78, 296.49, 307.3], y: 533.8 },
  mainEmployer: { x: 115.9, y: 517.3, w: 13.7 },
  // Part IV-A, the summary.
  19: LEFT_AMOUNT(408.4),
  20: LEFT_AMOUNT(388.9),
  21: LEFT_AMOUNT(369.5),
  22: LEFT_AMOUNT(350.1),
  23: LEFT_AMOUNT(331.0),
  24: LEFT_AMOUNT(311.6),
  "25A": LEFT_AMOUNT(292.1),
  "25B": LEFT_AMOUNT(272.3),
  26: LEFT_AMOUNT(252.4),
  28: LEFT_AMOUNT(213.1),
  // Part IV-B, the details.
  29: RIGHT_AMOUNT(779.4),
  30: RIGHT_AMOUNT(760.4),
  31: RIGHT_AMOUNT(740.7),
  32: RIGHT_AMOUNT(720.6),
  34: RIGHT_AMOUNT(681.0),
  35: RIGHT_AMOUNT(662.2),
  36: RIGHT_AMOUNT(642.9),
  37: RIGHT_AMOUNT(623.5),
  38: RIGHT_AMOUNT(604.1),
  39: RIGHT_AMOUNT(566.5),
  48: RIGHT_AMOUNT(359.8),
  52: RIGHT_AMOUNT(254.3),
  // Item 53: the printed name sits over the signature caption, centred on it.
  signer: { x: 179.7, y: 167.5 },
  employeeSigner: { x: 179.8, y: 137 },
  signedMonthDay: { edges: [415.7, 428.07, 440.93, 454.14, 466.1], y: 164.6 },
  signedYear: { edges: [466.1, 478.51, 491.37, 504.58, 516.5], y: 164.6 },
} as const;

const B = FORM_BOXES;

/** An amount as the form shows it: thousands separated, two decimals, no peso sign. */
export const formAmount = (v: Decimal) => formatPeso(v).replace("₱", "");

function text(item: string, box: Box, value: string | null | undefined): Placement[] {
  return value ? [{ item, x: box.x + PAD, y: box.y + BASELINE, text: value, align: "left", maxWidth: box.w - 2 * PAD }] : [];
}

function amount(item: keyof typeof B, value: Decimal | null, always = false): Placement[] {
  const box = B[item] as Box;
  if (!value || (value.isZero() && !always)) return [];
  return [{ item: String(item), x: box.x + box.w - PAD, y: box.y + BASELINE, text: formAmount(value), align: "right" }];
}

// One character per cell; a value that doesn't fill the box exactly is left out.
function comb(item: string, box: Comb, value: string | null | undefined): Placement[] {
  if (!value || value.length !== box.edges.length - 1) return [];
  return [...value].map((ch, i) => ({ item, x: (box.edges[i]! + box.edges[i + 1]!) / 2, y: box.y + BASELINE, text: ch, align: "center" as const }));
}

function mark(item: string, box: Box, on: boolean): Placement[] {
  return on ? [{ item, x: box.x + box.w / 2, y: box.y + 3.5, text: "X", align: "center" }] : [];
}

// 123-456-789 or 123-456-789-000 into the form's 3, 3, 3 and 5 digit boxes.
// A TIN without a branch code is the head office, 00000.
function tin(item: string, boxes: readonly Comb[], value: string | null): Placement[] {
  const d = value?.replace(/\D/g, "");
  if (!d || d.length < 9) return [];
  const parts = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9), d.slice(9).padStart(5, "0")];
  return boxes.flatMap((box, i) => comb(item, box, parts[i]));
}

const monthDay = (iso: string) => iso.slice(5, 7) + iso.slice(8, 10);

// One employee's 2316 for a year as placements on BIR's form. Boxes with
// nothing to say are left out: a detail line at ₱0, an unknown tax due, a
// missing TIN. The summary lines always print, ₱0 included.
export function certificatePlacements(f: CertificateFormInput): Placement[] {
  const c = f.page;
  const l = certificateLines(c);
  const y = String(f.year);
  // Item 2: the part of the year they worked here.
  const from = f.hireDate && f.hireDate > `${y}-01-01` && f.hireDate <= `${y}-12-31` ? f.hireDate : `${y}-01-01`;
  const to = f.separatedOn && f.separatedOn >= `${y}-01-01` && f.separatedOn < `${y}-12-31` ? f.separatedOn : `${y}-12-31`;
  const phone = f.contactNumber?.replace(/\D/g, "");
  const signer = [f.signer.name, f.signer.title].filter(Boolean).join(", ");
  return [
    ...comb("1", B.year, y),
    ...comb("2 from", B.from, monthDay(from)),
    ...comb("2 to", B.to, monthDay(to)),
    // Part I: the employee.
    ...tin("3", B.employeeTin, c.tin),
    ...text("4", B.employeeName, c.name),
    ...text("6", B.address, c.address),
    ...comb("7", B.birthMonthDay, c.birthDate && monthDay(c.birthDate)),
    ...comb("7", B.birthYear, c.birthDate?.slice(0, 4)),
    ...comb("8", B.contact, phone),
    ...amount(9, c.statutoryMinimumWage?.perDay ?? null),
    ...amount(10, c.statutoryMinimumWage?.perMonth ?? null),
    // B3 as built: ticked when any payslip that year was a minimum wage earner's.
    ...mark("11", B.minimumWageEarner, c.minimumWageEarner),
    // Part II: the present employer, the company, as the main employer.
    ...tin("12", B.employerTin, f.employer.tin),
    ...text("13", B.employerName, f.employer.name),
    ...text("14", B.employerAddress, f.employer.address),
    ...comb("14A", B.employerZip, f.employer.zipCode),
    ...mark("15", B.mainEmployer, true),
    // Part IV-A: the summary.
    ...amount(19, l.grossComp, true),
    ...amount(20, l.nonTaxable, true),
    ...amount(21, c.taxable, true),
    ...amount(22, c.previousTaxable),
    ...amount(23, l.grossTaxable, true),
    ...amount(24, c.taxDue),
    ...amount("25A", c.withheld, true),
    ...amount("25B", c.previousWithheld),
    ...amount(26, l.totalWithheld, true),
    // Item 27, the PERA tax credit, is always blank: nobody has one.
    ...amount(28, l.totalWithheld, true),
    // Part IV-B: the details, the worksheet's lines.
    ...amount(29, c.exempt.minimumWage),
    ...amount(30, c.exempt.holiday),
    ...amount(31, c.exempt.overtime),
    ...amount(32, c.exempt.nightDifferential),
    ...amount(34, c.nonTaxableThirteenth),
    ...amount(35, c.nonTaxableLeave),
    ...amount(36, c.contributions),
    ...amount(37, l.otherNonTaxable),
    ...amount(38, l.nonTaxable, true),
    ...amount(39, l.taxableOther),
    ...amount(48, l.taxableThirteenth),
    ...amount(52, c.taxable, true),
    // Items 53 and 54: printed names; both sign by hand.
    ...(signer ? [{ item: "53", ...B.signer, text: signer, align: "center" as const, maxWidth: 240 }] : []),
    { item: "54", ...B.employeeSigner, text: c.name, align: "center" as const, maxWidth: 280 },
    ...comb("53 date", B.signedMonthDay, f.dated && monthDay(f.dated)),
    ...comb("53 date", B.signedYear, f.dated?.slice(0, 4)),
  ];
}
