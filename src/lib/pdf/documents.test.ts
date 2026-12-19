import { renderToBuffer } from "@react-pdf/renderer";
import Decimal from "decimal.js";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import type { Payslip } from "../payslip";
import { CertificateDocument, ConsentDocument, ItineraryDocument, PayslipsDocument, PrivacyNoticeDocument, RegisterDocument, type CertificateDoc, type ConsentDoc, type CutoffInfo, type ItineraryDoc, type PayslipDoc } from "./documents";

// The PDFs read back as text: what someone holding the paper sees.
const d = (v: Decimal.Value) => new Decimal(v);
const zero = d(0);

function payslip(over: Partial<Payslip> = {}): Payslip {
  return {
    dailyRate: d(650), hourlyRate: d(81.25), overtimeByRate: [], overtimePay: zero, nightMinutes: 0, nightDifferentialPercent: d(10), nightDifferential: zero, regularNightMinutes: 0, regularNightDifferential: zero, rateChanged: false,
    daysWorked: 10, halfDays: 0, leaveDays: 0, sickLeaveDays: 0, paternityLeaveDays: 0, soloParentLeaveDays: 0, specialLeaveDays: 0, confidentialLeaveDays: 0, allocationDays: 0, maternityLeaveDays: 0, unusedLeaveDays: 0, otherBenefits: d(0), holidays: [], premiumDays: 0,
    paidDays: d(10), gross: d(6500), earnings: null, basicPay: d(6500), baleDays: zero, bale: zero,
    sss: d(350), philhealth: d(187), pagibig: d(100), employmentType: "regular", notCovered: false, contributionHalf: "month_end",
    contributionBase: d(13000), philhealthBase: null, owes: null, firstTook: null, notTaken: null, contributionsTakenOn: null, contributionsWaitFor: null, maternityMonth: false, governmentLoans: [], payBasis: "daily", fixedDays: 0,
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
  company: "Example ERP",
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
    expect(first).toContain("EXAMPLE ERP");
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

describe("a payslip on fixed pay (PAY-28)", () => {
  it("prints Fixed days in place of the attendance lines", async () => {
    const fixed = doc("EMP-0007", "Reyes, Ana", {
      payBasis: "fixed", fixedDays: 13, daysWorked: 0, paidDays: d(13), gross: d(8450),
      earnings: { fullDays: zero, halfDays: zero, paidLeave: zero, holidays: zero, premium: zero, overtime: zero, nightDifferential: zero, regularNightDifferential: zero, unusedLeave: zero, thirteenthMonth: zero, fixedDays: d(8450) },
    });
    const { text } = await pages(await renderToBuffer(PayslipsDocument({ docs: [fixed], cutoff })));
    expect(text[0]).toContain("Fixed days 13 days × ₱650.00 ₱8,450.00");
    for (const label of ["Full days", "Half days", "Holidays", "Premium", "Overtime"]) expect(text[0]).not.toContain(label);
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
    contactNumber: "09171234567", instructions: n === 1 ? "Bring cash" : null, address: null, ...over,
  });
  const itinerary = (count: number): ItineraryDoc => ({
    date: "2026-12-09", departure: "07:30", people: ["Andy Reyes", "Ben Cruz"], vehicle: "Toyota Hiace",
    stops: Array.from({ length: count }, (_, i) => stop(i + 1)), preparedBy: "Juan Dela Cruz",
  });
  const render = (count: number, paper: "a4" | "a6") =>
    renderToBuffer(ItineraryDocument({ itinerary: itinerary(count), company: "Example ERP", tin: "123-456-789-000", paper })).then(pages);

  it.each(["a4", "a6"] as const)("prints the sheet on %s", async (paper) => {
    const r = await render(3, paper);
    const text = r.text.join(" ");
    expect(r.count).toBe(1);
    expect(r.size[2]).toBeCloseTo(paper === "a4" ? 595.28 : 297.64, 1);
    for (const s of ["EXAMPLE ERP", "ITINERARY", "Wednesday, December 9, 2026", "Departure", "Vehicle", "Names", "TIN", "123-456-789-000", "Andy Reyes, Ben Cruz", "Toyota Hiace", "7:30 AM"]) expect(text).toContain(s);
    for (const s of ["No.", "Time", "Purpose", "Contact", "Status", "8:30 AM", "Drop Team 3, National Museum Manila", "Contact 2", "0917 123 4567", "Note: Bring cash"]) expect(text).toContain(s);
    expect(text.match(/Note:/g)).toHaveLength(1);
    expect(text).toContain("Prepared by: Juan Dela Cruz");
    expect(text).toContain("Received by:");
    expect(text).toContain("Remarks");
    expect(text).toContain("Page 1 of 1");
  });

  it("names the Status boxes on A4 only, where there is room, and prints the full address there", async () => {
    const [a4, a6] = [(await render(3, "a4")).text[0], (await render(3, "a6")).text[0]];
    expect(a4.match(/Not done/g)).toHaveLength(3);
    expect(a6).not.toMatch(/done/i);
    for (const text of [a4, a6]) expect(text).toContain("Brgy. Sample, Sample City");
    expect(a4).toContain("Tel. No.:");
    expect(a6).not.toContain("Tel. No.:");
  });

  it("fits 10 ordinary stops, the Remarks box and the signatures on one A4 page", async () => {
    const r = await render(10, "a4");
    expect(r.count).toBe(1);
    for (const s of ["Drop Team 10,", "Remarks", "Prepared by: Juan Dela Cruz", "Received by:", "Page 1 of 1"]) expect(r.text[0]).toContain(s);
  });

  it("runs 10 stops on A6 to a second page", async () => {
    const r = await render(10, "a6");
    expect(r.count).toBe(2);
    expect(r.text[0]).toContain("Drop Team 1,");
    expect(r.text[0]).toContain("Page 1 of 2");
    // The table heading repeats, and Remarks and the signatures go with the last stops.
    for (const text of r.text) expect(text).toContain("Purpose");
    expect(r.text[0]).not.toContain("Remarks");
    expect(r.text[1]).toContain("Remarks");
    expect(r.text[1]).toContain("Drop Team 10,");
    expect(r.text[1]).toContain("Page 2 of 2");
    expect(r.text[1]).toContain("Received by:");
  });

  it("splits a stop across pages only when it is too long for one A6 page", async () => {
    const printed = async (characters: number) => {
      const purpose = `START ${"bid ".repeat(characters / 4)}END`;
      const doc = { ...itinerary(1), stops: [stop(1, { instructions: null }), stop(2, { purpose })] };
      return (await pages(await renderToBuffer(ItineraryDocument({ itinerary: doc, company: "Example ERP", tin: null, paper: "a6" })))).text;
    };
    expect((await printed(640)).filter((t) => /START|END/.test(t))).toHaveLength(1);
    const long = await printed(980);
    expect(long[0]).toContain("START");
    expect(long[1]).toContain("END");
  });

  it.each(["a4", "a6"] as const)("prints a stop's address between its purpose and its Note on %s, and nothing without one", async (paper) => {
    const doc = { ...itinerary(1), stops: [stop(1, { address: "12 Rizal Ave, Sample City" }), stop(2)] };
    const text = (await pages(await renderToBuffer(ItineraryDocument({ itinerary: doc, company: "Example ERP", tin: null, paper })))).text.join(" ");
    expect(text).toContain("Drop Team 1, National Museum Manila Address: 12 Rizal Ave, Sample City Note: Bring cash");
    expect(text.match(/Address:/g)).toHaveLength(1);
    expect(text).not.toContain("null");
  });

  it("breaks a pasted link in the address, so it stays in its column", async () => {
    const link = "https://maps.app.goo.gl/AbCdEfGh123456789";
    const doc = { ...itinerary(1), stops: [stop(1, { address: link })] };
    const text = (await pages(await renderToBuffer(ItineraryDocument({ itinerary: doc, company: "Example ERP", tin: null, paper: "a6" })))).text.join(" ");
    expect(text).not.toContain(link);
    expect(text.replace(/\s/g, "")).toContain(link);
  });

  it("fits 10 stops with one-line addresses on one A4 page, and moves Remarks to a second page for longer ones", async () => {
    const printed = async (address: string) => {
      const doc = { ...itinerary(1), stops: Array.from({ length: 10 }, (_, i) => stop(i + 1, { address })) };
      return pages(await renderToBuffer(ItineraryDocument({ itinerary: doc, company: "Example ERP", tin: null })));
    };
    expect((await printed("Padre Burgos Ave, Manila")).count).toBe(1);
    const long = await printed("Unit 4B, 2nd Floor, 118 Sumulong Highway, Brgy. Mambugan, Sample City");
    expect(long.count).toBe(2);
    expect(long.text[0]).not.toContain("Remarks");
    expect(long.text[1]).toContain("Received by:");
  });

  it("counts the address when it decides whether a stop is too long for one A6 page", async () => {
    const printed = async (address: string | null) => {
      const doc = { ...itinerary(1), stops: [stop(1), stop(2, { purpose: `START ${"bid ".repeat(140)}`, address, instructions: "END" })] };
      return (await pages(await renderToBuffer(ItineraryDocument({ itinerary: doc, company: "Example ERP", tin: null, paper: "a6" })))).text;
    };
    expect((await printed(null)).filter((t) => /START|END/.test(t))).toHaveLength(1);
    const long = await printed("Rizal ".repeat(33).trim());
    expect(long[0]).toContain("START");
    expect(long[1]).toContain("END");
  });

  it("says when there is no vehicle or TIN", async () => {
    const doc = { ...itinerary(1), vehicle: null, departure: null };
    const text = (await pages(await renderToBuffer(ItineraryDocument({ itinerary: doc, company: "Example ERP", tin: null })))).text.join(" ");
    expect(text).toContain("No vehicle");
    expect(text).toContain("TIN —");
    expect(text).not.toContain("Departure");
  });

  it("leaves Contact blank for a stop with no contact person or contact number", async () => {
    const doc = { ...itinerary(1), stops: [stop(1, { contactPerson: null, contactNumber: null })] };
    const text = (await pages(await renderToBuffer(ItineraryDocument({ itinerary: doc, company: "Example ERP", tin: null })))).text.join(" ");
    expect(text).toContain("Drop Team 1, National Museum Manila");
    expect(text.match(/Contact/g)).toHaveLength(1);
    expect(text).not.toContain("null");
  });
});

describe("ConsentDocument", () => {
  const base = { company: "Example ERP", employee: { name: "Ana Cruz", job: "Clerk" }, period: "November 1–15, 2026", payDay: "November 13, 2026" };
  const render = (deduction: ConsentDoc["deduction"]) => renderToBuffer(ConsentDocument({ doc: { ...base, deduction } })).then(pages);

  it("prints a bale's days, rate and amount, priced like the payslip, on one A4 page", async () => {
    const r = await render({ kind: "bale", days: 1.5, dailyRate: d("650.25"), note: "School fees" });
    const text = r.text.join(" ");
    expect(r.count).toBe(1);
    expect(r.size[2]).toBeCloseTo(595.28, 1);
    for (const s of ["EXAMPLE ERP", "AUTHORIZATION TO DEDUCT FROM WAGES", "Ana Cruz", "Clerk", "November 1–15, 2026", "November 13, 2026"]) expect(text).toContain(s);
    // 1.5 × ₱650.25 = ₱975.375, rounded half-up to the centavo.
    for (const s of ["Cash advance (bale)", "1.5 days", "₱650.25", "₱975.38", "School fees"]) expect(text).toContain(s);
    expect(text).toContain("Nine hundred seventy-five pesos and 38 centavos");
    expect(text).toContain("I, Ana Cruz, agree to have ₱975.38");
    expect(text).toContain("Signature over printed name");
    expect(text).toContain("Date signed");
  });

  it("prints an adjustment's amount and reason, without the minus sign", async () => {
    const text = (await render({ kind: "adjustment", amount: d("-2000"), reason: "Broken phone" })).text.join(" ");
    for (const s of ["Broken phone", "₱2,000.00", "Two thousand pesos", "I, Ana Cruz, agree to have ₱2,000.00", "November 1–15, 2026"]) expect(text).toContain(s);
    expect(text).not.toContain("-₱");
    expect(text).not.toContain("Cash advance");
  });
});

describe("CertificateDocument", () => {
  const base: CertificateDoc = {
    letterhead: { businessName: "Example ERP", address: "Sample City", phoneNumbers: "(02) 8123 4567", email: "office@example.test", approvedBy: "Maria Santos" },
    employee: { firstName: "Ana", middleName: "Reyes", lastName: "Cruz", sex: "female", job: "Clerk", hireDate: "2012-03-04", separatedOn: null },
    monthlyPay: null,
    issuedOn: "2026-12-14",
    number: "2026-0013",
  };
  const render = (over: Partial<CertificateDoc> = {}, employee: Partial<CertificateDoc["employee"]> = {}) =>
    renderToBuffer(CertificateDocument({ doc: { ...base, ...over, employee: { ...base.employee, ...employee } } })).then(pages);

  it("certifies a current employee in the present tense, on one A4 page", async () => {
    const r = await render();
    const text = r.text.join(" ");
    expect(r.count).toBe(1);
    expect(r.size[2]).toBeCloseTo(595.28, 1);
    for (const s of ["EXAMPLE ERP", "Sample City", "(02) 8123 4567", "office@example.test", "CERTIFICATE OF EMPLOYMENT", "TO WHOM IT MAY CONCERN:"]) expect(text).toContain(s);
    expect(text).toContain("This is to certify that Ms ANA REYES CRUZ has been employed by Example ERP since March 4, 2012 as CLERK.");
    expect(text).toContain("This certificate is issued upon the request of Ms Cruz for whatever legal purpose it may serve.");
    expect(text).toContain("Issued on 14 December 2026 at Sample City.");
    for (const s of ["Maria Santos", "Proprietress / General Manager", "Certificate no. 2026-0013"]) expect(text).toContain(s);
    expect(text).not.toContain("Monthly pay");
  });

  it("certifies a separated employee in the past tense, with full dates and no reason", async () => {
    const text = (await render({}, { sex: "male", firstName: "Ben", middleName: null, lastName: "Lim", separatedOn: "2026-09-02" })).text.join(" ");
    expect(text).toContain("This is to certify that Mr BEN LIM was employed by Example ERP from March 4, 2012 to September 2, 2026 as CLERK.");
    expect(text).toContain("upon the request of Mr Lim for");
    expect(text).not.toMatch(/resign|retire|laid off|terminat|reason/i);
  });

  it("uses no honorific when sex isn't set", async () => {
    const text = (await render({}, { sex: null })).text.join(" ");
    expect(text).toContain("This is to certify that ANA REYES CRUZ has been employed");
    expect(text).toContain("upon the request of Cruz for");
    expect(text).not.toMatch(/\bM[rs]\b/);
  });

  it("shows monthly pay only when asked", async () => {
    expect((await render({ monthlyPay: d("16900") })).text.join(" ")).toContain("Monthly pay: ₱16,900.00");
  });

  it("leaves out letterhead fields not set, and the signatory's name when there is none", async () => {
    const text = (await render({ letterhead: { businessName: null, address: null, phoneNumbers: null, email: null, approvedBy: null } })).text.join(" ");
    expect(text).toContain("EXAMPLE ERP");
    expect(text).toContain("Proprietress / General Manager");
    expect(text).not.toContain("null");
    expect(text).not.toContain("Maria Santos");
  });
});

describe("privacy notice (REC-9)", () => {
  it("prints Tagalog, then English, then the signature lines, on one A4 sheet", async () => {
    const { count, text } = await pages(await renderToBuffer(PrivacyNoticeDocument()));
    expect(count).toBeLessThanOrEqual(2);
    const all = text.join(" ");
    const at = (t: string) => all.indexOf(t);
    expect(at("1. Ano ang itinatago")).toBeGreaterThan(-1);
    expect(at("1. Ano ang itinatago")).toBeLessThan(at("1. What we keep about you"));
    expect(at("1. What we keep about you")).toBeLessThan(at("I have read and understood this notice."));
    expect(all).toContain("I understand this consent is required");
  });
});
