import type { StatusTone } from "@/components/status";
import { MONTHS, formatDayMonth, formatLongDate, pickMonth, todayInManila } from "./dates";
import { dueStatus, type DueStatus } from "./due-dates";
import type { Money } from "./money";

// The report rows on Payroll › Reports & Exports (PAY-10, PAY-21). Each row
// comes from one function: what the system knows about a report and its period
// in, the name, figures, status and numbered steps out. A step is ticked only from what
// the system sees, never by a click.

/** A logged download (report_downloads): who, by name, and when. */
export type Download = { by: string; at: string };
/** The cutoff a card waits on: its page, whether it's approved, and when it was. */
export type CutoffFact = { id: string; approved: boolean; approvedAt: string | null } | null;

export type CardStep = {
  label: string;
  href: string;
  done: boolean;
  late: boolean;
  /** Under the label: who did it and when once done, else a hint for when it's next. */
  note: string | null;
  /** The action link's words when it's the next step. */
  action: string;
};
/** A figure box on the row; amount is null before any payslip. */
export type Figure = { label: string; amount: Money | null };
export type ReportCard = {
  title: string;
  figures: Figure[];
  status: { label: string; tone: StatusTone };
  late: boolean;
  steps: CardStep[];
  href: string;
};
/** A year-end card also gives its due date and how near it is, for the Year-end reports tabs. */
export type YearEndCard = ReportCard & { state: DueStatus; due: string };

const TONE: Record<DueStatus, StatusTone> = { none: "grey", upcoming: "grey", soon: "amber", late: "red", recorded: "green" };

function status(s: DueStatus, due: string, recorded: string) {
  const label = { none: "Not approved yet", upcoming: `Due ${formatLongDate(due)}`, soon: `Due ${formatLongDate(due)}`, late: `Late · was due ${formatLongDate(due)}`, recorded }[s];
  return { label, tone: TONE[s] };
}

// The latest download made once the figures were final: at or after the approval.
function finalDownload(downloads: Download[], cutoff: CutoffFact): Download | null {
  if (!cutoff?.approved) return null;
  const after = cutoff.approvedAt ? Date.parse(cutoff.approvedAt) : -Infinity;
  return downloads.filter((d) => Date.parse(d.at) >= after).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] ?? null;
}

const cutoffHref = (c: CutoffFact) => (c ? `/payroll/cutoffs/${c.id}` : "/payroll");
const employees = (n: number) => `${n} ${n === 1 ? "employee" : "employees"}`;
const day = (stamp: string) => formatDayMonth(todayInManila(new Date(stamp)));
// A done status's date: "Downloaded December 11, 2026".
const stampDate = (stamp: string) => formatLongDate(todayInManila(new Date(stamp)));
// A done download's note: "Dec 11 · Juan Dela Cruz".
const byWhom = (d: Download | null) => (d ? `${day(d.at)} · ${d.by}` : null);
const allHave = (n: number) => `All ${n} ${n === 1 ? "has" : "have"} one`;
// The first step on every card: the cutoff the report waits on.
function approveStep(label: string, cutoff: CutoffFact): CardStep {
  const done = Boolean(cutoff?.approved);
  return {
    label,
    href: cutoffHref(cutoff),
    done,
    late: false,
    note: done ? (cutoff?.approvedAt ? `Approved ${day(cutoff.approvedAt)}` : null) : "Reports count approved payrolls only.",
    action: "Open the cutoff",
  };
}
// The download step, left out without Payroll Export.
const downloadStep = (canExport: boolean, step: CardStep) => (canExport ? [step] : []);

// files: the list (PDF, CSV) and the upload file (PAY-22) both log as the agency's download.
const AGENCY = {
  sss: { name: "SSS", id: "SSS number", files: "SSS list or file" },
  philhealth: { name: "PhilHealth", id: "PhilHealth number", files: "PhilHealth list or EPRS file" },
  pagibig: { name: "Pag-IBIG", id: "Pag-IBIG MID", files: "Pag-IBIG list or file" },
} as const;

export type RemittanceFacts = {
  agency: keyof typeof AGENCY;
  /** The month, "2027-01-01". */
  month: string;
  today: string;
  due: string;
  secondCutoff: CutoffFact;
  employees: number;
  /** With what pay couldn't cover (covered by employer). */
  employeeShare: Money;
  /** With SSS's EC, so the two shares add up to what's remitted. */
  employerShare: Money;
  missingIds: number;
  downloads: Download[];
  recorded: { paidOn: string; referenceNo: string } | null;
  canExport: boolean;
};

// SSS, PhilHealth or Pag-IBIG for a month: second cutoff approved, missing ID
// numbers added, the list or upload file downloaded, the remittance recorded.
export function remittanceCard(f: RemittanceFacts): ReportCard {
  const a = AGENCY[f.agency];
  const name = MONTHS[Number(f.month.slice(5, 7)) - 1];
  const href = `/payroll/reports/remittances?month=${f.month.slice(0, 7)}&agency=${f.agency}`;
  const approved = Boolean(f.secondCutoff?.approved);
  const s = dueStatus({ due: f.due, today: f.today, approved, recorded: Boolean(f.recorded) });
  const download = finalDownload(f.downloads, f.secondCutoff);
  const idsDone = f.employees > 0 && f.missingIds === 0;
  const steps: CardStep[] = [
    approveStep(`Approve ${name}'s second cutoff`, f.secondCutoff),
    {
      label: f.missingIds ? `Add the missing ${a.id} for ${employees(f.missingIds)}` : `Check every employee's ${a.id}`,
      href,
      done: idsDone,
      late: false,
      note: idsDone ? allHave(f.employees) : f.missingIds ? "Add them on each employee's page." : null,
      action: "See who",
    },
    ...downloadStep(f.canExport, {
      label: `Download the ${a.files}`,
      href,
      done: Boolean(download),
      late: false,
      note: download ? byWhom(download) : `Upload it on ${a.name}'s site, then pay.`,
      action: "Download",
    }),
    {
      label: "Record the remittance",
      href,
      done: Boolean(f.recorded),
      late: s === "late",
      note: f.recorded
        ? `Remitted ${formatDayMonth(f.recorded.paidOn)} · ${f.recorded.referenceNo}`
        : `Enter the date paid and the ${f.agency === "sss" ? "SSS PRN" : "receipt number"}.`,
      action: "Record remittance",
    },
  ];
  return {
    title: a.name,
    figures: [
      { label: "Employee share", amount: f.employees ? f.employeeShare : null },
      { label: "Employer share", amount: f.employees ? f.employerShare : null },
    ],
    status: status(s, f.due, f.recorded ? `Remitted ${formatLongDate(f.recorded.paidOn)}` : ""),
    late: s === "late",
    steps,
    href,
  };
}

export type FilingFacts = {
  month: string;
  today: string;
  due: string;
  secondCutoff: CutoffFact;
  employees: number;
  withheld: Money;
  downloads: Download[];
  recorded: { paidOn: string; referenceNo: string } | null;
  canExport: boolean;
};

// The Monthly withholding return (BIR 1601-C) for a month: second cutoff
// approved, its figures downloaded, the filing recorded on Remittances' BIR tab.
export function filingCard(f: FilingFacts): ReportCard {
  const name = MONTHS[Number(f.month.slice(5, 7)) - 1];
  // The return and its filing are both on Remittances' BIR tab.
  const href = `/payroll/reports/remittances?month=${f.month.slice(0, 7)}&agency=bir`;
  const approved = Boolean(f.secondCutoff?.approved);
  const s = dueStatus({ due: f.due, today: f.today, approved, recorded: Boolean(f.recorded) });
  const download = finalDownload(f.downloads, f.secondCutoff);
  return {
    title: "BIR 1601-C",
    figures: [{ label: "Tax withheld", amount: f.employees ? f.withheld : null }],
    status: status(s, f.due, f.recorded ? `Filed ${formatLongDate(f.recorded.paidOn)}` : ""),
    late: s === "late",
    steps: [
      approveStep(`Approve ${name}'s second cutoff`, f.secondCutoff),
      ...downloadStep(f.canExport, {
        label: "Download the figures",
        href,
        done: Boolean(download),
        late: false,
        note: download ? byWhom(download) : "Type them into eBIRForms or eFPS.",
        action: "Download",
      }),
      {
        label: "Record the filing",
        href,
        done: Boolean(f.recorded),
        late: s === "late",
        note: f.recorded
          ? `Filed ${formatDayMonth(f.recorded.paidOn)} · ${f.recorded.referenceNo}`
          : "Enter the date filed and the eFPS or eBIRForms reference number.",
        action: "Record filing",
      },
    ],
    href,
  };
}

export type ThirteenthMonthFacts = {
  year: number;
  today: string;
  decemberFirst: CutoffFact;
  employees: number;
  amount: Money;
  paidOn: string | null;
  downloads: Download[];
  canExport: boolean;
};

// 13th-month pay for a year (PAY-8): December 1–15 approved, the payslips
// downloaded, paid by December 24.
export function thirteenthMonthCard(f: ThirteenthMonthFacts): YearEndCard {
  const href = `/payroll/reports/year-end?year=${f.year}&report=13th-month`;
  const due = `${f.year}-12-24`;
  const approved = Boolean(f.decemberFirst?.approved);
  const s = dueStatus({ due, today: f.today, approved, recorded: Boolean(f.paidOn) });
  const download = finalDownload(f.downloads, f.decemberFirst);
  return {
    title: "13th-month pay",
    figures: [{ label: "13th-month pay", amount: f.employees ? f.amount : null }],
    status: status(s, due, f.paidOn ? `Paid ${formatLongDate(f.paidOn)}` : ""),
    late: s === "late",
    state: s,
    due,
    steps: [
      approveStep("Approve December 1–15", f.decemberFirst),
      ...downloadStep(f.canExport, {
        label: "Download the 13th-month payslips",
        href,
        done: Boolean(download),
        late: false,
        note: download ? byWhom(download) : null,
        action: "Download",
      }),
      {
        label: "Pay the 13th month",
        href,
        done: Boolean(f.paidOn),
        late: s === "late",
        note: f.paidOn ? `Paid ${formatDayMonth(f.paidOn)}` : "Pay it by December 24.",
        action: "Pay 13th month",
      },
    ],
    href,
  };
}

export type CertificateFacts = {
  year: number;
  today: string;
  decemberSecond: CutoffFact;
  employees: number;
  withheld: Money;
  missingTins: number;
  downloads: Download[];
  canExport: boolean;
};

// The Certificate of Compensation (BIR 2316) for a year, to each employee by
// January 31: December 16–31 approved, missing TINs added, the BIR 2316 forms
// downloaded. A download of the final figures counts as done.
export function certificateCard(f: CertificateFacts): YearEndCard {
  const href = `/payroll/reports/year-end?year=${f.year}&report=bir-2316`;
  const due = `${f.year + 1}-01-31`;
  const approved = Boolean(f.decemberSecond?.approved);
  const download = finalDownload(f.downloads, f.decemberSecond);
  const s = dueStatus({ due, today: f.today, approved, recorded: Boolean(download) });
  return {
    title: "BIR 2316",
    figures: [{ label: "Tax withheld", amount: f.employees ? f.withheld : null }],
    status: status(s, due, download ? `Downloaded ${stampDate(download.at)}` : ""),
    late: s === "late",
    state: s,
    due,
    steps: [
      approveStep("Approve December 16–31", f.decemberSecond),
      tinStep(f.employees, f.missingTins, href),
      ...downloadStep(f.canExport, {
        label: "Download the BIR 2316 forms",
        href,
        done: Boolean(download),
        late: s === "late",
        note: download ? byWhom(download) : "Give each employee their copy by January 31.",
        action: "Download",
      }),
    ],
    href,
  };
}

// Every employee on the report needs a TIN.
function tinStep(count: number, missing: number, href: string): CardStep {
  const done = count > 0 && missing === 0;
  return {
    label: missing ? `Add the missing TIN for ${employees(missing)}` : "Check every employee's TIN",
    href,
    done,
    late: false,
    note: done ? allHave(count) : missing ? "Add them on each employee's page." : null,
    action: "See who",
  };
}

export type YearEndFacts = { year: number; today: string; decemberSecond: CutoffFact };

export type AlphalistFacts = YearEndFacts & { employees: number; missingTins: number; downloads: Download[]; canExport: boolean };

// The year's alphalist for the Annual information return (BIR 1604-C), due
// January 31: December 16–31 approved, the DAT file downloaded. A download of
// the final figures counts as done.
export function alphalistCard(f: AlphalistFacts): YearEndCard {
  const href = `/payroll/reports/year-end?year=${f.year}&report=alphalist`;
  const due = `${f.year + 1}-01-31`;
  const approved = Boolean(f.decemberSecond?.approved);
  const download = finalDownload(f.downloads, f.decemberSecond);
  const s = dueStatus({ due, today: f.today, approved, recorded: Boolean(download) });
  return {
    title: "Alphalist",
    figures: [],
    status: status(s, due, download ? `Downloaded ${stampDate(download.at)}` : ""),
    late: s === "late",
    state: s,
    due,
    steps: [
      approveStep("Approve December 16–31", f.decemberSecond),
      tinStep(f.employees, f.missingTins, href),
      ...downloadStep(f.canExport, {
        label: "Download the DAT file",
        href,
        done: Boolean(download),
        late: s === "late",
        note: download ? byWhom(download) : "Check it in BIR's Validation Module, then send it by January 31.",
        action: "Download",
      }),
    ],
    href,
  };
}

export type AnnexFFacts = YearEndFacts & {
  employees: number;
  qualified: number;
  /** Qualified employees with no TIN. */
  missingTins: number;
  downloads: Download[];
  canExport: boolean;
};

// The list of employees qualified for substituted filing (Annex F, PAY-21),
// sent with the 2316 copies by February 28: December 16–31 approved, missing
// TINs added, the PDF downloaded. A download of the final figures counts as done.
export function annexFCard(f: AnnexFFacts): YearEndCard {
  const href = `/payroll/reports/year-end?year=${f.year}&report=annex-f`;
  const due = pickMonth(`${f.year + 1}-02`, f.today).to;
  const approved = Boolean(f.decemberSecond?.approved);
  const download = finalDownload(f.downloads, f.decemberSecond);
  const s = dueStatus({ due, today: f.today, approved, recorded: Boolean(download) });
  return {
    title: "Annex F",
    figures: [],
    status: status(s, due, download ? `Downloaded ${stampDate(download.at)}` : ""),
    late: s === "late",
    state: s,
    due,
    steps: [
      approveStep("Approve December 16–31", f.decemberSecond),
      tinStep(f.qualified, f.missingTins, href),
      ...downloadStep(f.canExport, {
        label: "Download Annex F",
        href,
        done: Boolean(download),
        late: s === "late",
        note: download ? byWhom(download) : `${f.qualified} of ${employees(f.employees)} qualify. Send it with the 2316 copies.`,
        action: "Download",
      }),
    ],
    href,
  };
}

