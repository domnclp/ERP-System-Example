import type Decimal from "decimal.js";
import type { Remittance } from "./contributions";
import { byName } from "./cutoff-payroll";
import { cells, digits, formAmount, inCell, mmDdYyyy, onLine, upper, type Placement } from "./form-placements";
import { sum } from "./money";

// SSS's Contribution Collection List (R-3), REV. 08-99, filled onto SSS's own
// US Letter landscape PDF (PAY-21). Positions are in PDF points from the bottom
// left of its 792 × 612 page, measured from the form's own lines. The form is
// quarterly: one row per employee with SS and EC for each month of the quarter.

export type R3Row = {
  employee: {
    id: string;
    last_name: string;
    first_name: string;
    middle_name: string | null;
    name_extension: string | null;
    sss_no: string | null;
    separated_on: string | null;
  };
  sent: { sss: Remittance };
};

export type R3Input = {
  /** The quarter's last month's first day, "2026-12-01". */
  quarterEnd: string;
  /** The quarter's three months in order: the SSS list's rows and the recorded remittance (null leaves the payment details blank). */
  months: { rows: R3Row[]; remitted: { paidOn: string; referenceNo: string } | null }[];
  employer: { sssNo: string | null; name: string | null; address: string | null; zipCode: string | null; phone: string | null };
  /** The BIR 2316 signer, printed under "Certified correct and paid"; the signature and date stay blank. */
  signer: { name: string | null; title: string | null };
};

const ROWS_PER_PAGE = 15;
const MONTHS = ["1st month", "2nd month", "3rd month"] as const;

const R3 = {
  // The employer ID's 13 cells, 2, 8 and 3 digits.
  employerId: [42.9, 55.2, 64.9, 78.2, 90.1, 101.3, 111.7, 122.2, 132.6, 144.5, 156, 167.5, 178.3, 191.6],
  employerIdY: 498.2,
  name: { x: 195, y: 499, w: 402 },
  phone: { x: 46, y: 469, w: 142 },
  address: { x: 195, y: 469, w: 402 },
  // The Regular circle's centre; a bullet's middle sits about 2.6 points above its baseline.
  regular: { x: 622, y: 469.9 },
  // Quarter ending: MM YYYY, one digit a cell.
  quarter: [695.2, 706.4, 717.6, 728.9, 740.2, 751.4, 762],
  quarterY: 499.5,
  // The 15 rows' bottom edges; text sits 5 points up, level with the printed row numbers.
  rowBottoms: [411.6, 396, 380.3, 362.4, 346.4, 330.4, 314.6, 298.7, 283.4, 265, 247.1, 229.2, 211.4, 195.7, 179.9],
  ssNumber: [42.9, 54.6, 65.4, 76.9, 88.1, 99.2, 110.5, 121.8, 132.4, 144.2, 155],
  // The name column has no lines: after the printed row number, split under its labels.
  surname: [164.5, 240],
  givenName: [240, 338],
  mi: [338, 379.9],
  // Whole pesos, one digit a cell, as the form's sample shows.
  ss: [
    [379.9, 393.5, 406.3, 419.8, 431.9, 442.7],
    [442.7, 457.4, 470.3, 482.8, 495.5, 507.2],
    [507.2, 519.8, 531.2, 544.4, 557.5, 569.5],
  ],
  ec: [
    [569.5, 581.8, 594.5, 606.2],
    [606.2, 616.2, 627.5, 638.9],
    [638.9, 649.9, 661.2, 672.6],
  ],
  separation: [672.6, 684.5, 695, 706.2, 717.2, 728.8, 739.7, 751.1, 762],
  // Totals for this page, in the rows' columns.
  pageTotalY: 170.4,
  // Grand total and payment details: one line a month, level with the printed 1st, 2nd and 3rd.
  monthY: [133.4, 122, 112.7],
  grandSs: [80, 147.6],
  grandEc: [147.6, 206],
  grandTotal: [206, 269],
  trSbr: [269, 336.6],
  datePaid: [336.6, 389.5],
  amountPaid: [389.5, 475.3],
  // Certified correct and paid: the printed name over its line, the designation on its line.
  signerName: { x: 610, y: 145.5, w: 85 },
  signerTitle: { x: 596, y: 123, w: 55 },
  // Page N of N: three cells each.
  page: [711.5, 722.8, 734, 745.8],
  pageY: 153.5,
  pages: [711.4, 722.6, 733.8, 745.7],
  pagesY: 128.3,
} as const;

// An amount in the digit cells as whole pesos; one with centavos, or too long, prints in full across them. Zero is left blank.
function amount(item: string, edges: readonly number[], y: number, v: Decimal): Placement[] {
  if (v.isZero()) return [];
  if (v.isInteger() && v.toFixed(0).length < edges.length) return cells(item, edges, y, v.toFixed(0), "right");
  return inCell(item, [edges[0]!, edges.at(-1)!], y, formAmount(v), "right");
}

/** SS is the employee and employer shares; the SSS table's shares include the MPF part, as SSS bills it. */
const ss = (r: Remittance | null) => (r ? r.employee.plus(r.employer) : null);

type Line = { employee: R3Row["employee"]; months: (Remittance | null)[] };

function rowPlacements(line: Line, n: number, quarter: { from: string; to: string }): Placement[] {
  const y = R3.rowBottoms[n - 1]! + 5;
  const e = line.employee;
  const separated = e.separated_on && e.separated_on >= quarter.from && e.separated_on <= quarter.to ? e.separated_on : null;
  return [
    ...cells(`SS number ${n}`, R3.ssNumber, y, digits(e.sss_no)),
    // The form's example writes the suffix after the surname: "San Juan Jr., Lucio A.".
    ...inCell(`surname ${n}`, R3.surname, y, upper([e.last_name, e.name_extension].filter(Boolean).join(" "))),
    ...inCell(`given name ${n}`, R3.givenName, y, upper(e.first_name)),
    ...inCell(`MI ${n}`, R3.mi, y, e.middle_name?.trim() ? `${upper(e.middle_name)![0]}.` : null, "center"),
    ...line.months.flatMap((m, i) =>
      m ? [...amount(`SS ${MONTHS[i]} ${n}`, R3.ss[i]!, y, ss(m)!), ...amount(`EC ${MONTHS[i]} ${n}`, R3.ec[i]!, y, m.ec)] : [],
    ),
    ...(separated ? cells(`separation date ${n}`, R3.separation, y, separated.slice(5, 7) + separated.slice(8, 10) + separated.slice(0, 4)) : []),
  ];
}

/**
 * The quarter's R-3 as pages of placements: 15 employees a page, by last name,
 * "Nothing follows" on the line after the last one, each page's totals, and
 * the grand total and payment details per month on the last page. Boxes with
 * nothing to say are left out.
 */
export function r3Placements(input: R3Input): Placement[][] {
  const { employer } = input;
  const year = input.quarterEnd.slice(0, 4);
  const endMonth = Number(input.quarterEnd.slice(5, 7));
  const quarter = { from: `${year}-${String(endMonth - 2).padStart(2, "0")}-01`, to: `${input.quarterEnd.slice(0, 8)}31` };

  // One line per employee with SSS in any month of the quarter.
  const lines = new Map<string, Line>();
  input.months.forEach((m, i) => {
    for (const r of m.rows) {
      if (r.sent.sss.total.isZero()) continue;
      const line = lines.get(r.employee.id) ?? { employee: r.employee, months: [null, null, null] };
      line.months[i] = r.sent.sss;
      lines.set(r.employee.id, line);
    }
  });
  const rows = [...lines.values()].sort((a, b) => byName(a.employee, b.employee));

  const pages: Line[][] = [];
  for (let i = 0; i < rows.length; i += ROWS_PER_PAGE) pages.push(rows.slice(i, i + ROWS_PER_PAGE));
  if (!pages.length) pages.push([]);

  const header: Placement[] = [
    ...cells("employer ID no.", R3.employerId, R3.employerIdY, digits(employer.sssNo)),
    ...onLine("registered employer name", R3.name, upper(employer.name)),
    ...onLine("tel. no.", R3.phone, employer.phone?.trim()),
    ...onLine("address", R3.address, upper([employer.address?.trim(), employer.zipCode?.trim()].filter(Boolean).join(" "))),
    // The form says to shade the employer type's circle.
    { item: "regular", ...R3.regular, text: "•", align: "center" },
    ...cells("quarter ending", R3.quarter, R3.quarterY, input.quarterEnd.slice(5, 7) + year),
    ...onLine("certified by", R3.signerName, upper(input.signer.name), "center"),
    ...onLine("designation", R3.signerTitle, upper(input.signer.title), "center"),
    ...cells("of pages", R3.pages, R3.pagesY, String(pages.length), "right"),
  ];

  // The grand total and payment details go on the last page only, as the form says.
  const grand: Placement[] = input.months.flatMap((m, i) => {
    const y = R3.monthY[i]!;
    const sent = rows.flatMap((r) => r.months[i] ?? []);
    const ssTotal = sum(sent.map((s) => ss(s)!));
    const ecTotal = sum(sent.map((s) => s.ec));
    const total = ssTotal.plus(ecTotal);
    return [
      ...(total.isZero()
        ? []
        : [
            ...inCell(`grand total SS ${MONTHS[i]}`, R3.grandSs, y, formAmount(ssTotal), "right"),
            ...inCell(`grand total EC ${MONTHS[i]}`, R3.grandEc, y, formAmount(ecTotal), "right"),
            ...inCell(`grand total ${MONTHS[i]}`, R3.grandTotal, y, formAmount(total), "right"),
          ]),
      ...(m.remitted
        ? [
            ...inCell(`TR/SBR no. ${MONTHS[i]}`, R3.trSbr, y, m.remitted.referenceNo, "center"),
            ...inCell(`date paid ${MONTHS[i]}`, R3.datePaid, y, mmDdYyyy(m.remitted.paidOn), "center"),
            // The amount paid is the month's list total (PAY-21).
            ...inCell(`amount paid ${MONTHS[i]}`, R3.amountPaid, y, formAmount(total), "right"),
          ]
        : []),
    ];
  });

  return pages.map((page, p) => [
    ...header,
    ...cells("page", R3.page, R3.pageY, String(p + 1), "right"),
    ...page.flatMap((line, j) => rowPlacements(line, j + 1, quarter)),
    // "Write Nothing Follows in the line immediately after the last employee": a full page has no such line.
    ...(p === pages.length - 1 && page.length < ROWS_PER_PAGE
      ? inCell("nothing follows", [R3.surname[0], R3.mi[1]], R3.rowBottoms[page.length]! + 5, "NOTHING FOLLOWS", "center")
      : []),
    ...MONTHS.flatMap((label, i) => {
      const sent = page.flatMap((r) => r.months[i] ?? []);
      return [
        ...amount(`page total SS ${label}`, R3.ss[i]!, R3.pageTotalY, sum(sent.map((s) => ss(s)!))),
        ...amount(`page total EC ${label}`, R3.ec[i]!, R3.pageTotalY, sum(sent.map((s) => s.ec))),
      ];
    }),
    ...(p === pages.length - 1 ? grand : []),
  ]);
}
