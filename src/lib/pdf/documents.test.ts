import { renderToBuffer } from "@react-pdf/renderer";
import Decimal from "decimal.js";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import type { Payslip } from "../payslip";
import { ItineraryDocument, PayslipsDocument, RegisterDocument, type CutoffInfo, type ItineraryDoc, type PayslipDoc } from "./documents";

// The PDFs read back as text: what someone holding the paper sees.
const d = (v: Decimal.Value) => new Decimal(v);
const zero = d(0);

function payslip(over: Partial<Payslip> = {}): Payslip {
  return {
    dailyRate: d(650), hourlyRate: d(81.25), overtimeByRate: [], overtimePay: zero, nightMinutes: 0, nightDifferentialPercent: d(10), nightDifferential: zero, regularNightMinutes: 0, regularNightDifferential: zero, rateChanged: false,
    daysWorked: 10, halfDays: 0, leaveDays: 0, sickLeaveDays: 0, paternityLeaveDays: 0, soloParentLeaveDays: 0, specialLeaveDays: 0, confidentialLeaveDays: 0, allocationDays: 0, maternityLeaveDays: 0, unusedLeaveDays: 0, otherBenefits: d(0), holidays: [], premiumDays: 0,
    paidDays: d(10), gross: d(6500), earnings: null, basicPay: d(6500), baleDays: zero, bale: zero,
    sss: d(350), philhealth: d(187), pagibig: d(100), employmentType: "regular", notCovered: false, contributionHalf: "month_end",
    contributionBase: d(13000), philhealthBase: null, owes: null, firstTook: null, notTaken: null, contributionsTakenOn: null, contributionsWaitFor: null, maternityMonth: false, governmentLoans: [],
    notes: [], employer: { sss: zero, philhealth: zero, pagibig: zero, ec: zero }, lateMinutes: 0, undertimeMinutes: 0,
    lateUndertime: zero, taxablePay: null, minimumWageEarner: false, yearEnd: null, withholdingTax: zero, deductions: d(637), adjustments: [], adjustmentTotal: zero,
    net: d(5863), approvedOvertimeMinutes: 0, blockers: [], warnings: [], finalPay: null,
    ...over,
  };
}

const doc = (no: string, name: string, over: Partial<Payslip> = {}): PayslipDoc => ({
  employee: { no, name, job: "Clerk", department: "Office" },
  payslip: payslip(over),
  basis: { sss: null, philhealth: null, pagibig: null, tax: null },
});

const cutoff: CutoffInfo = {
  period: "Nov 1–14, 2026",
  longPeriod: "November 1–14, 2026",
  payDay: "Fri, Nov 13, 2026",
  status: "In review",
  approved: false,
  generated: "Nov 10, 2026, 2:00 PM",
  company: "Acme Enterprises",
  preparedBy: "Juan Dela Cruz",
  approvedBy: "Maria Santos",
};

async function pages(buffer: Buffer) {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: false });
  return { count: pdf.numPages, text: text.map((t) => t.replace(/\s+/g, " ")), size: (await pdf.getPage(1)).view };
}

describe("RegisterDocument", () => {
  // Already in last-name order, as loadCutoffPayroll gives them.
  const docs = [doc("EMP-0002", "Bautista, Jose"), doc("EMP-0001", "Cruz, Ana", { bale: d(650), deductions: d(1287), net: d(5213) })];

  it("heads the register like the payslip, with the full company details", async () => {
    const [first] = (await pages(await renderToBuffer(RegisterDocument({ docs, cutoff })))).text;
    expect(first).toContain("ACME ENTERPRISES");
    expect(first).toContain("Sample City");
    expect(first).toContain("Tel. No.");
    expect(first).toContain("info@example.com");
    expect(first).toContain("PAYROLL REGISTER");
    expect(first).toContain("November 1–14, 2026");
    expect(first).not.toContain("Amounts in Philippine pesos");
    expect(first).not.toContain("Pay day");
    expect(first).toContain("DRAFT");
  });

  it("lists each number beside its name, the columns, totals and signatures", async () => {
    const [first] = (await pages(await renderToBuffer(RegisterDocument({ docs, cutoff })))).text;
    for (const h of ["Total", "Net pay", "No.", "Employee"]) expect(first).toContain(h);
    for (const h of ["EARNINGS", "DEDUCTIONS"]) expect(first).not.toContain(h);
    expect(first).toMatch(/EMP-0002 Bautista, Jose.*EMP-0001 Cruz, Ana/);
    // Cruz's total deductions, and the totals row's.
    expect(first).toContain("1,287.00");
    expect(first).toContain("1,924.00");
    expect(first).toContain("11,076.00");
    expect(first).toContain("Prepared by");
    expect(first).toContain("Juan Dela Cruz");
    expect(first).toContain("Maria Santos");
  });

  it("repeats the heading row on every page of a long register", async () => {
    const many = Array.from({ length: 60 }, (_, i) => doc(`EMP-${String(i).padStart(4, "0")}`, `Person ${i}, Test`));
    const { count, text } = await pages(await renderToBuffer(RegisterDocument({ docs: many, cutoff: { ...cutoff, approved: true } })));
    expect(count).toBeGreaterThan(1);
    expect(text[1]).toContain("Net pay");
    expect(text[1]).toContain(`Page 2 of ${count}`);
    expect(text[0]).not.toContain("DRAFT");
  });
});

describe("paper sizes", () => {
  const nine = Array.from({ length: 9 }, (_, i) => doc(`EMP-${i}`, `Person ${i}, Test`));

  it("prints four payslips per Letter sheet, on Letter-sized pages", async () => {
    const { count, size, text } = await pages(await renderToBuffer(PayslipsDocument({ docs: nine, cutoff, perPage: 4, paper: "letter" })));
    expect(count).toBe(3);
    expect(size.slice(2)).toEqual([612, 792]);
    expect(text[0]).toContain("Person 0, Test");
    expect(text[0]).toContain("Person 3, Test");
    expect(text[0]).not.toContain("Person 4, Test");
  });

  it("prints one payslip per Long sheet", async () => {
    const { count, size } = await pages(await renderToBuffer(PayslipsDocument({ docs: nine.slice(0, 2), cutoff, perPage: 1, paper: "long" })));
    expect(count).toBe(2);
    expect(size.slice(2)).toEqual([612, 936]);
  });

  it("keeps one payslip per A6 page by default", async () => {
    const { size } = await pages(await renderToBuffer(PayslipsDocument({ docs: nine.slice(0, 1), cutoff })));
    expect(size[2]).toBeCloseTo(297.64, 1);
  });

  it("lays the register across a Long sheet", async () => {
    const { size } = await pages(await renderToBuffer(RegisterDocument({ docs: nine, cutoff, paper: "long" })));
    expect(size.slice(2)).toEqual([936, 612]);
  });
});

describe("the payslip in serif", () => {
  it("still fits a full payslip on one A6 page", async () => {
    const full = doc("EMP-0099", "Dela Cruz-Santos, Maria Concepcion", {
      halfDays: 2, leaveDays: 1, sickLeaveDays: 1, unusedLeaveDays: 3, premiumDays: 2,
      holidays: [{ date: "2026-11-30", name: "Bonifacio Day" }],
      overtimePay: d(812.5), nightMinutes: 60, nightDifferential: d(10.56), regularNightMinutes: 240, regularNightDifferential: d(32.5), bale: d(1300), withholdingTax: d(412.5), lateMinutes: 45, lateUndertime: d(60.94),
      notes: ["SSS, PhilHealth and Pag-IBIG are taken on the second cutoff's pay.", "Daily rate changed on Nov 9."],
      adjustments: [
        { amount: d(500), reason: "Correction for the Oct 16–31 cutoff, two days missed", kind: "other", taxable: false },
        { amount: d(-250), reason: "Uniform", kind: "other", taxable: false },
        { amount: d(150), reason: "Rice allowance", kind: "other", taxable: false },
      ],
      governmentLoans: [
        { id: "a", kind: "sss_salary", amount: d(600), notTaken: zero },
        { id: "b", kind: "pagibig_multi_purpose", amount: d(250), notTaken: d(200) },
      ],
    });
    const { count, text } = await pages(await renderToBuffer(PayslipsDocument({ docs: [full, full], cutoff })));
    expect(count).toBe(2);
    expect(text[0]).toContain("NET PAY");
    expect(text[0]).toContain("SSS salary loan");
    expect(text[0]).toContain("Pag-IBIG multi-purpose loan ₱200.00 not taken");
    expect(text[0]).toContain("Received by");
    expect(text[0]).toContain("Night differential, regular hours 4 h after 10 PM in regular hours, 10% of the day's rate");
  });
});

describe("ItineraryDocument", () => {
  const stop = (n: number, over: Partial<ItineraryDoc["stops"][number]> = {}) => ({
    time: n === 1 ? "08:30" : null, purpose: `Drop Team ${n}, National Museum Manila`, contactPerson: `Contact ${n}`,
    contactNumber: "09171234567", instructions: n === 1 ? "Bring cash" : null, ...over,
  });
  const itinerary = (count: number): ItineraryDoc => ({
    date: "2026-12-09", departure: "07:30", people: ["Andy Reyes", "Ben Cruz"], vehicle: "Toyota Hiace",
    stops: Array.from({ length: count }, (_, i) => stop(i + 1)), preparedBy: "Juan Dela Cruz",
  });
  const render = (count: number, paper: "a4" | "a6") =>
    renderToBuffer(ItineraryDocument({ itinerary: itinerary(count), company: "Acme Enterprises", tin: "123-456-789-000", paper })).then(pages);

  it.each(["a4", "a6"] as const)("prints the sheet on %s", async (paper) => {
    const r = await render(3, paper);
    const text = r.text.join(" ");
    expect(r.count).toBe(1);
    expect(r.size[2]).toBeCloseTo(paper === "a4" ? 595.28 : 297.64, 1);
    for (const s of ["ACME ENTERPRISES", "ITINERARY", "December 9, 2026", "123-456-789-000", "Andy Reyes, Ben Cruz", "Toyota Hiace", "7:30 AM"]) expect(text).toContain(s);
    for (const s of ["Time", "Purpose", "Contact", "Status", "8:30 AM", "Drop Team 3, National Museum Manila", "Contact 2", "0917 123 4567", "Note: Bring cash"]) expect(text).toContain(s);
    expect(text.match(/Note:/g)).toHaveLength(1);
    expect(text).toContain("Prepared by: Juan Dela Cruz");
    expect(text).toContain("Received by:");
    // The Status column is blank: its heading is the only "Status" on the page.
    expect(text.match(/Status/g)).toHaveLength(1);
  });

  it("runs 10 stops on A6 to a second page", async () => {
    const r = await render(10, "a6");
    expect(r.count).toBe(2);
    expect(r.text[0]).toContain("Drop Team 1,");
    expect(r.text[1]).toContain("Drop Team 10,");
    expect(r.text[1]).toContain("Page 2 of 2");
    expect(r.text[1]).toContain("Received by:");
  });

  it("says when there is no vehicle or TIN", async () => {
    const doc = { ...itinerary(1), vehicle: null, departure: null };
    const text = (await pages(await renderToBuffer(ItineraryDocument({ itinerary: doc, company: "Acme Enterprises", tin: null })))).text.join(" ");
    expect(text).toContain("No vehicle");
    expect(text).not.toContain("Departure");
  });
});
