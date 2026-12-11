// The downloads of one cutoff (PAY-10), their choices and their files: the
// one list the Export menu, Reports & Exports and the download route share, so
// they can't disagree. Pure.

/** Sheet sizes in PDF points, portrait. Letter is 8.5 × 11 in, Long 8.5 × 13 in. */
export const PAPER = {
  a6: { label: "A6", width: 297.64, height: 419.53 },
  a4: { label: "A4", width: 595.28, height: 841.89 },
  letter: { label: "Letter (8.5 × 11)", width: 612, height: 792 },
  long: { label: "Long (8.5 × 13)", width: 612, height: 936 },
} as const;
export type Paper = keyof typeof PAPER;
type Sheet = Exclude<Paper, "a6">;
const SHEETS: Sheet[] = ["a4", "letter", "long"];

export type Download =
  | { kind: "payslips"; perPage: 1; paper: Paper }
  | { kind: "payslips"; perPage: 4; paper: Sheet }
  | { kind: "register"; paper: Sheet }
  | { kind: "register-csv" }
  | { kind: "payout-csv" };

/** What the URL asks for: payslips-4-letter.pdf, register-long.pdf, register.csv. */
export function fileOf(d: Download) {
  if (d.kind === "payslips") return `payslips-${d.perPage}-${d.paper}.pdf`;
  if (d.kind === "register") return `register-${d.paper}.pdf`;
  return d.kind === "register-csv" ? "register.csv" : "payout.csv";
}

/** The download a file names, or null when it isn't one (a 404). */
export function readFile(file: string): Download | null {
  if (file === "register.csv") return { kind: "register-csv" };
  if (file === "payout.csv") return { kind: "payout-csv" };
  const slips = /^payslips-([14])-(a6|a4|letter|long)\.pdf$/.exec(file);
  if (slips) {
    const paper = slips[2] as Paper;
    if (slips[1] === "1") return { kind: "payslips", perPage: 1, paper };
    return paper === "a6" ? null : { kind: "payslips", perPage: 4, paper };
  }
  const register = /^register-(a4|letter|long)\.pdf$/.exec(file);
  return register ? { kind: "register", paper: register[1] as Sheet } : null;
}

/** The name it's saved as: payslips-4-per-page-letter-2026-11-01.pdf. */
export function saveAs(d: Download, periodStart: string) {
  if (d.kind === "payslips") return `payslips-${d.perPage}-per-page-${d.paper}-${periodStart}.pdf`;
  if (d.kind === "register") return `payroll-register-${d.paper}-${periodStart}.pdf`;
  return `${d.kind === "register-csv" ? "payroll-register" : "payout"}-${periodStart}.csv`;
}

/** One row of the Export menu: a file to download, or a step with more choices. */
export type MenuStep = { label: string; pdf: boolean; file?: string; next?: { title: string; choices: MenuStep[] } };

const papers = (title: string, list: Paper[], make: (p: Paper) => Download): MenuStep["next"] => ({
  title,
  choices: list.map((p) => ({ label: PAPER[p].label, pdf: true, file: fileOf(make(p)) })),
});

// Payslips → 1 or 4 per page → paper; Register (PDF) → paper; CSVs in one click
// (Super Admin, 2026-11-10). A6 is for one payslip per page only.
export const EXPORT_MENU: MenuStep[] = [
  {
    label: "Payslips (PDF)",
    pdf: true,
    next: {
      title: "Payslips (PDF)",
      choices: [
        { label: "1 per page", pdf: true, next: papers("1 per page", ["a6", ...SHEETS], (paper) => ({ kind: "payslips", perPage: 1, paper })) },
        { label: "4 per page", pdf: true, next: papers("4 per page", SHEETS, (paper) => ({ kind: "payslips", perPage: 4, paper: paper as Sheet })) },
      ],
    },
  },
  { label: "Register (PDF)", pdf: true, next: papers("Register (PDF)", SHEETS, (paper) => ({ kind: "register", paper: paper as Sheet })) },
  { label: "Register (CSV)", pdf: false, file: "register.csv" },
  { label: "Payout list (CSV)", pdf: false, file: "payout.csv" },
];

// The year's 13th-month downloads (PAY-8, PAY-10) use the cutoff files' names,
// without the payout list.
export type ThirteenthDownload = Exclude<Download, { kind: "payout-csv" }>;
export const THIRTEENTH_MENU: MenuStep[] = EXPORT_MENU.filter((s) => s.file !== "payout.csv");

export function readThirteenthFile(file: string): ThirteenthDownload | null {
  const d = readFile(file);
  return d && d.kind !== "payout-csv" ? d : null;
}

/** The name it's saved as: 13th-month-payslips-4-per-page-letter-2026.pdf. */
export function saveThirteenthAs(d: ThirteenthDownload, year: number) {
  if (d.kind === "payslips") return `13th-month-payslips-${d.perPage}-per-page-${d.paper}-${year}.pdf`;
  if (d.kind === "register") return `13th-month-register-${d.paper}-${year}.pdf`;
  return `13th-month-register-${year}.csv`;
}

// How big a payslip (A6) can be drawn inside a box, keeping its shape.
const fit = (width: number, height: number) => Math.min(width / PAPER.a6.width, height / PAPER.a6.height);

/** One payslip per sheet: enlarged as far as the sheet allows (2× on A4). */
export function oneUpScale(paper: Paper) {
  return fit(PAPER[paper].width, PAPER[paper].height);
}

/** Four per sheet: each payslip shrunk just enough for its quarter, never enlarged. About 94% on Letter. */
export function fourUpScale(paper: Sheet) {
  return Math.min(1, fit(PAPER[paper].width / 2, PAPER[paper].height / 2));
}
