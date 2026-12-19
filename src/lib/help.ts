// The Help list (SYS-11): chapters in order, one per module, each with its pages and their sections.
// It drives Help's contents, "On this page", the breadcrumb, Previous/Next and search.
import type { Database } from "@/lib/supabase/database.types";

type Module = Database["public"]["Enums"]["app_module"];
type Action = Database["public"]["Enums"]["app_action"];

export type HelpSection = { id: string; heading: string; words?: string[] };
export type HelpPage = { slug: string; title: string; summary: string; sections: HelpSection[] };
/** A chapter needs its module's view permission. */
export type HelpChapter = { slug: string; title: string; module: Module; pages: HelpPage[] };

export const HELP: HelpChapter[] = [
  {
    slug: "payroll",
    title: "Payroll",
    module: "payroll",
    pages: [
      {
        slug: "introduction",
        title: "Payroll introduction",
        summary: "Learn what payroll is, how cutoffs move through approval, what each permission allows, and how to read the cutoff cards and payroll register. Then see how to create a cutoff.",
        sections: [
          { id: "what-is-payroll", heading: "What is payroll?", words: ["terminal", "biometric", "punch", "attendance clerk", "payroll manager", "dole", "bir"] },
          { id: "pay-cycle", heading: "Each cutoff runs through the approval workflow", words: ["approval workflow status", "open", "in review", "approved", "locked", "status"] },
          { id: "permissions", heading: "Payroll Permissions", words: ["permission", "access", "role", "missing button"] },
          { id: "cards", heading: "Payroll cutoff cards", words: ["charts", "totals", "deductions", "donut", "approval workflow status", "needs attention"] },
          { id: "register", heading: "Payroll Register", words: ["table", "payslip", "needs a look", "columns"] },
          { id: "create-cutoff", heading: "Creating a new cutoff", words: ["create a cutoff", "new cutoff", "period start", "period end", "pay day", "two cutoffs", "first cutoff", "month-end"] },
        ],
      },
      {
        slug: "run-a-cutoff",
        title: "Run a cutoff",
        summary: "Every step from creating a cutoff to locking it, and how to send one back.",
        sections: [
          { id: "create", heading: "1. Create the cutoff", words: ["new cutoff", "pay day", "period", "dates", "first cutoff", "month-end"] },
          { id: "attendance", heading: "2. Enter attendance", words: ["import", "csv", "punch", "manual entry", "attendance sheet", "needs a look"] },
          { id: "requests", heading: "3. Decide requests, cash advances and adjustments", words: ["bale", "cash advance", "adjustment", "overtime", "late", "undertime", "absence", "approve request"] },
          { id: "review", heading: "4. Send it for review", words: ["send for review", "needs attention", "ready for review", "in review"] },
          { id: "approve", heading: "5. Check and approve", words: ["approve payroll", "payroll register", "approval blocker", "warning", "draft"] },
          { id: "lock", heading: "6. Pay, then lock", words: ["lock cutoff", "locked", "final"] },
          { id: "send-back", heading: "Send a cutoff back", words: ["send back", "reopen", "undo", "reason", "mistake"] },
          { id: "thirteenth-month", heading: "Pay the 13th month by December 24", words: ["13th month", "thirteenth month", "pay 13th month", "estimate", "shortfall", "overpayment", "december 24"] },
          { id: "special-cases", heading: "Special cases and open questions", words: ["archive cutoff", "remove cutoff", "gap", "pay day holiday"] },
        ],
      },
      {
        slug: "deductions",
        title: "Deductions",
        summary: "SSS, PhilHealth, Pag-IBIG and withholding tax: which cutoff takes each, where the figures come from, and the tables in force.",
        sections: [
          { id: "split", heading: "Which cutoff takes what", words: ["first cutoff", "month-end", "contributions", "split", "true-up"] },
          { id: "sss", heading: "SSS", words: ["social security", "msc", "monthly salary credit", "ec", "true-up"] },
          { id: "philhealth", heading: "PhilHealth", words: ["premium", "monthly basic salary", "313"] },
          { id: "pagibig", heading: "Pag-IBIG", words: ["hdmf", "₱200", "given back"] },
          { id: "tax", heading: "Withholding tax", words: ["bir", "taxable pay", "taxable", "income tax", "semi-monthly"] },
          { id: "loans", heading: "Government loans", words: ["sss salary loan", "calamity loan", "pag-ibig multi-purpose loan", "loan", "amortization", "not taken"] },
          { id: "withholding-return", heading: "Monthly withholding return (BIR 1601-C)", words: ["1601-c", "monthly withholding return", "items 14 to 36", "ebirforms", "efps", "withholding tax", "csv"] },
          { id: "remit", heading: "Remittances, filing and due dates", words: ["remit", "remitted", "filed", "1601-c", "monthly withholding return", "due date", "late", "reference number", "reports & exports", "checklist", "downloaded"] },
          { id: "certificate", heading: "Certificate of Compensation (BIR 2316)", words: ["2316", "bir form", "certificate", "signer", "tin", "worksheet", "leaver"] },
          { id: "annex-f", heading: "Substituted filing and Annex F", words: ["annex f", "substituted filing", "notary", "income tax return", "itr", "2316", "previous employer"] },
          { id: "alphalist", heading: "Alphalist (BIR 1604-C)", words: ["alphalist", "1604-c", "1604c", "dat file", "validation module", "schedule 1", "schedule 2", "annual information return"] },
          { id: "other-benefits", heading: "Bonuses and other benefits", words: ["other benefit", "bonus", "christmas bonus", "₱90,000", "de minimis", "unused leave", "12 days", "allowance", "retirement pay", "retired", "ra 7641"] },
          { id: "minimum-wage", heading: "Minimum wage earners", words: ["mwe", "tax exempt", "₱645", "wage order", "exempt"] },
          { id: "example", heading: "A month at ₱645 a day", words: ["worked example", "example", "sample"] },
          { id: "special-cases", heading: "Special cases and open questions", words: ["contributions not taken", "no pay", "waits for", "net pay below zero"] },
        ],
      },
      {
        slug: "holidays-and-rest-days",
        title: "Holidays and rest days",
        summary: "How regular holidays, special non-working days and rest days are paid, worked or not.",
        sections: [
          { id: "regular", heading: "Regular holidays", words: ["holiday pay", "automatic", "unworked", "paid without work"] },
          { id: "special", heading: "Special non-working days", words: ["no work no pay", "special working day"] },
          { id: "pay", heading: "Pay for working a rest day or holiday", words: ["premium", "rates", "130%", "200%", "260%", "sunday", "double pay"] },
          { id: "mark", heading: "Mark a worked holiday or rest day", words: ["present", "half day", "attendance sheet"] },
          { id: "add", heading: "Add a holiday", words: ["holiday calendar", "proclamation", "eid", "new holiday"] },
          { id: "example", heading: "Examples at ₱645 a day", words: ["worked example", "example"] },
          { id: "special-cases", heading: "Special cases and open questions", words: ["absent before holiday", "absent the working day before", "lookback", "two holidays in a row", "not paid"] },
        ],
      },
      {
        slug: "questions-for-the-accountant",
        title: "Questions for the accountant",
        summary: "Every payroll question still waiting on the company's accountant, why it matters, and what the system does until it's answered.",
        sections: [
          { id: "before-you-call", heading: "Before you call", words: ["accountant", "bookkeeper", "open question", "go-live", "to confirm"] },
          { id: "contributions", heading: "SSS, PhilHealth and Pag-IBIG", words: ["contribution table", "ec", "sss base", "taxable adjustment", "maternity", "late", "undertime", "leaver"] },
          { id: "tax", heading: "Withholding tax and the 13th month", words: ["minimum wage earner", "mwe", "exempt", "bracket", "13th month", "shortfall", "january", "retirement pay", "ra 7641"] },
          { id: "certificate", heading: "Certificate of Compensation (BIR 2316)", words: ["2316", "bir 2316", "minimum wage box", "rest-day premium", "part of the year"] },
          { id: "maternity", heading: "Maternity leave", words: ["salary differential", "maternity benefit advance", "allocation", "father", "caregiver", "ra 11210"] },
          { id: "bir", heading: "BIR returns", words: ["efps", "ebirforms", "1601-c", "monthly withholding return", "due date", "eopt", "surcharge"] },
          { id: "agencies", heading: "Agency uploads", words: ["upload", "sample file", "e-ccl", "r3", "eprs", "esrs", "pay-22", "remittance"] },
        ],
      },
    ],
  },
  {
    slug: "inventory",
    title: "Inventory",
    module: "inventory",
    pages: [
      {
        slug: "introduction",
        title: "Inventory introduction",
        summary: "Learn the two stockrooms, items, available stock, average unit price and stock value, and what each permission allows.",
        sections: [
          { id: "what-is-inventory", heading: "What is Inventory?", words: ["stockroom", "office stockroom", "materials stockroom", "category", "logbook", "movement", "inv-1", "inv-2", "inv-3"] },
          { id: "items", heading: "Items, sizes and units", words: ["item", "size", "unit", "piece", "foot", "new item", "inv-4"] },
          { id: "stock", heading: "Available stock and the stock card", words: ["available stock", "stock card", "balance", "low stock", "out of stock", "in stock", "reorder level", "inv-8", "inv-14"] },
          { id: "value", heading: "Average unit price and stock value", words: ["average unit price", "unit price", "stock value", "total inventory value", "price", "peso"] },
          { id: "permissions", heading: "Inventory permissions", words: ["permission", "access", "role", "inventory manager", "procurement head", "missing button", "inv-16"] },
        ],
      },
      {
        slug: "receive-and-release",
        title: "Receive and release",
        summary: "Record receipts, releases, returns and write-offs, and a supplier's free replacement.",
        sections: [
          { id: "receive", heading: "Receive items", words: ["receipt", "supplier", "proof of purchase", "sales invoice", "official receipt", "photo", "delivered by", "rider", "received by", "inv-5"] },
          { id: "receipts", heading: "The Receipts page", words: ["receipts", "spent", "top suppliers", "needs a look", "export", "csv", "suppliers tab"] },
          { id: "release", heading: "Release items", words: ["release", "job order", "office use", "signed slip", "taken by", "inv-6"] },
          { id: "return", heading: "Return stock", words: ["return to supplier", "return from job", "one return covers one trip", "trip", "inv-7"] },
          { id: "write-off", heading: "Write off damaged stock", words: ["write-off", "write off", "damaged", "broken", "reason"] },
          { id: "replacement", heading: "A free replacement or a refund", words: ["other receipt", "replacement", "replaced", "refund", "free"] },
          { id: "special-cases", heading: "Special cases", words: ["backdated", "below 0", "decimals", "both stockrooms", "movements page", "inv-15"] },
        ],
      },
      {
        slug: "counts",
        title: "Counts",
        summary: "Count what is on the shelf, set opening balances, and decide the counts that wait for approval.",
        sections: [
          { id: "count", heading: "Count the stock", words: ["count", "blind count", "shelf", "matches", "adjusted", "inv-10"] },
          { id: "year-end", heading: "The Year-end count", words: ["year-end count", "december full count", "december 31", "send the year-end count", "inv-10"] },
          { id: "opening", heading: "Opening balances", words: ["opening balance", "go-live", "first count", "full count", "inv-12"] },
          { id: "tolerance", heading: "The 2% tolerance", words: ["count difference", "2%", "adjustment", "tolerance", "waiting for approval", "inv-11"] },
          { id: "waiting", heading: "Decide waiting counts", words: ["waiting counts", "approve", "refuse", "large drop", "procurement head"] },
          { id: "special-cases", heading: "Special cases and open questions", words: ["balance of 0", "you counted this", "archived"] },
        ],
      },
      {
        slug: "year-end",
        title: "The Year-end list",
        summary: "Save the year's list of stock at Dec 31 for BIR, and download a saved one.",
        sections: [
          { id: "save", heading: "Save the Year-end list", words: ["year-end list", "inventory list", "bir", "december 31", "close the year", "save the year-end list", "inv-20"] },
          { id: "warnings", heading: "Before you save", words: ["no unit cost", "at 0", "warning", "missing receipt", "opening unit cost"] },
          { id: "download", heading: "See and download a saved list", words: ["saved lists", "download", "csv", "pdf", "prepared by", "approved by", "export"] },
          { id: "special-cases", heading: "Special cases", words: ["already saved", "stock changed", "never changes", "waiting"] },
        ],
      },
      {
        slug: "fixing-mistakes",
        title: "Fixing mistakes",
        summary: "Change or cancel a movement, what a count locks, and how to rename, archive or delete an item.",
        sections: [
          { id: "change", heading: "Change a movement", words: ["change", "wrong price", "wrong supplier", "wrong date", "changed", "change log", "inv-9"] },
          { id: "lines", heading: "Change a line's item or remove a line", words: ["duplicate", "wrong item", "remove line", "missed line", "same proof number"] },
          { id: "cancel", heading: "Cancel a movement", words: ["cancel", "saved twice", "cancelled", "undo"] },
          { id: "count-lock", heading: "What a count locks", words: ["count lock", "locked", "locked by the count"] },
          { id: "items", heading: "Rename, archive or delete an item", words: ["rename", "edit item", "unit", "category", "archive", "restore", "delete", "archived", "inv-4"] },
          { id: "special-cases", heading: "Special cases", words: ["below 0", "already came back", "cancel the return first", "refresh the page"] },
        ],
      },
    ],
  },
  {
    slug: "itinerary",
    title: "Itinerary",
    module: "itinerary",
    pages: [
      {
        slug: "make-an-itinerary",
        title: "Make an itinerary",
        summary: "Plan a day's errands: pick the people and the vehicle, add the stops, and see the warnings before you save.",
        sections: [
          { id: "make", heading: "Make an itinerary", words: ["new itinerary", "date", "people", "employee", "vehicle", "departure time", "etd", "save itinerary", "itin-2"] },
          { id: "stops", heading: "Add the stops", words: ["stop", "purpose", "address", "contact person", "contact number", "instructions", "time", "add stop", "remove stop", "10 stops", "itin-3", "itin-4"] },
          { id: "warnings", heading: "Read the warnings", words: ["clash", "two itineraries", "same day", "out of service", "double booked", "itin-7"] },
          { id: "change", heading: "Change, archive or restore it", words: ["edit", "read-only", "end of the date", "archive", "restore", "show archived", "list", "filter", "itin-5", "itin-6"] },
          { id: "special-cases", heading: "Special cases", words: ["past date", "separated", "no vehicle", "landline", "11th stop", "delete", "itin-2", "itin-3", "itin-4"] },
        ],
      },
      {
        slug: "put-stops-in-order",
        title: "Put the stops in order",
        summary: "Move stops up and down, add Google places, let Suggest order find the fastest route, and check it on the map.",
        sections: [
          { id: "move", heading: "Move the stops yourself", words: ["move up", "move down", "reorder", "order", "renumber", "itin-6"] },
          { id: "places", heading: "Add a place and set the start and end", words: ["google", "google maps", "place", "start", "end", "office place", "finish at the last stop", "directions", "itin-8"] },
          { id: "suggest", heading: "Suggest the fastest order", words: ["suggest order", "fastest", "drive time", "route", "use this order", "keep mine", "backtrack", "itin-9"] },
          { id: "route-map", heading: "Read the route map", words: ["map", "route map", "pin", "line", "drive time", "driving", "has no place", "itin-13"] },
          { id: "without-google", heading: "When Google isn't set up", words: ["google maps isn't set up yet", "browser key", "server key", "api key", "map id", "hidden", "itin-11"] },
          { id: "special-cases", heading: "Special cases", words: ["times stay as typed", "last stop stays last", "couldn't suggest", "couldn't draw the route", "one stop", "date has passed", "itin-8", "itin-9", "itin-13"] },
        ],
      },
      {
        slug: "print-it",
        title: "Print it",
        summary: "Download the itinerary as a PDF in A4 or A6 for the driver to carry.",
        sections: [
          { id: "download", heading: "Download the PDF", words: ["pdf", "a4", "a6", "download", "print", "export", "itin-10"] },
          { id: "sheet", heading: "What is on the sheet", words: ["status", "prepared by", "received by", "tin", "note", "address", "instructions", "contact", "itin-10"] },
          { id: "special-cases", heading: "Special cases", words: ["second page", "10 stops", "places not printed", "archived", "after the date", "itin-10"] },
        ],
      },
    ],
  },
  {
    slug: "employees",
    title: "Employees",
    module: "employees",
    pages: [
      {
        slug: "certificate-of-employment",
        title: "Certificate of employment",
        summary: "Print a certificate of employment for an employee or a leaver, with or without monthly pay, and mark it as released.",
        sections: [
          { id: "print", heading: "Print a certificate", words: ["coe", "certificate of employment", "proof of employment", "monthly pay", "leaver", "archived", "rec-8"] },
          { id: "what-it-says", heading: "What it says", words: ["letterhead", "ms", "mr", "honorific", "hire date", "last day of work", "signature", "proprietress", "reason for leaving"] },
          { id: "release", heading: "Number and release", words: ["certificate number", "mark as released", "released", "reprint", "record"] },
        ],
      },
    ],
  },
  {
    slug: "audit-log",
    title: "Audit log",
    module: "audit",
    pages: [
      {
        slug: "read-the-log",
        title: "Read the audit log",
        summary: "See who changed what and when, with the value before and after.",
        sections: [
          { id: "read", heading: "Find a change", words: ["audit log", "who changed", "history", "daily rate", "dates", "admin", "record", "rec-4"] },
          { id: "what-is-logged", heading: "What is logged", words: ["delete", "5 years", "government id", "download", "payslip", "trail", "rec-3"] },
        ],
      },
    ],
  },
];

export const helpHref = (chapter: HelpChapter, page: HelpPage, section?: string) =>
  `/help/${chapter.slug}/${page.slug}${section ? `#${section}` : ""}`;

export function visibleChapters(can: (module: Module, action: Action) => boolean, chapters = HELP) {
  return chapters.filter((c) => can(c.module, "view"));
}

type Placed = { chapter: HelpChapter; page: HelpPage };

/** A page with its neighbours in reading order, across chapters. Null when it isn't in the list. */
export function placeOf(chapterSlug: string, pageSlug: string, chapters = HELP) {
  const all: Placed[] = chapters.flatMap((chapter) => chapter.pages.map((page) => ({ chapter, page })));
  const i = all.findIndex((p) => p.chapter.slug === chapterSlug && p.page.slug === pageSlug);
  if (i < 0) return null;
  return { ...all[i], previous: all[i - 1] ?? null, next: all[i + 1] ?? null };
}

export type HelpHit = { section: HelpSection | null; score: number };
export type HelpResult = Placed & { hits: HelpHit[] };

/**
 * Help search: a page title or section heading that holds the query scores 2, a search word 1.
 * Ignores case and extra spaces. Pages come back best first, each with its hits best first
 * (a null section is the page itself). Only the chapters passed in are searched.
 */
export function searchHelp(query: string, chapters: HelpChapter[]): HelpResult[] {
  const q = query.trim().replace(/\s+/g, " ").toLowerCase();
  if (!q) return [];
  const has = (text: string) => text.toLowerCase().includes(q);
  const results: HelpResult[] = [];
  for (const chapter of chapters) {
    for (const page of chapter.pages) {
      const hits: HelpHit[] = [];
      if (has(page.title)) hits.push({ section: null, score: 2 });
      for (const section of page.sections) {
        const score = has(section.heading) ? 2 : section.words?.some(has) ? 1 : 0;
        if (score) hits.push({ section, score });
      }
      if (hits.length) results.push({ chapter, page, hits: hits.sort((a, b) => b.score - a.score) });
    }
  }
  return results.sort((a, b) => b.hits[0].score - a.hits[0].score);
}

/** A section's heading, so a page's headings can't drift from the list. Throws on a wrong id. */
export function headings(chapterSlug: string, pageSlug: string) {
  const page = placeOf(chapterSlug, pageSlug)?.page;
  return (id: string) => {
    const s = page?.sections.find((x) => x.id === id);
    if (!s) throw new Error(`No Help section ${chapterSlug}/${pageSlug}#${id}`);
    return s.heading;
  };
}
