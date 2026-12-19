import { renderToBuffer } from "@react-pdf/renderer";
import Decimal from "decimal.js";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { sheetDepartments, type SheetRow } from "../time-record";
import { certificateLines, RemittanceDocument, TimeRecordsSheetDocument, type CertificatePage } from "./reports";

const d = (v: number) => new Decimal(v);
const base: CertificatePage = {
  no: "EMP-0001",
  name: "Cruz, Ana B.",
  tin: null,
  address: null,
  birthDate: null,
  minimumWageEarner: false,
  statutoryMinimumWage: null,
  gross: d(400000),
  adjustments: d(5000),
  thirteenth: d(100000),
  otherBenefits: d(0),
  nonTaxableThirteenth: d(90000),
  nonTaxableLeave: d(0),
  exempt: { minimumWage: d(0), holiday: d(0), overtime: d(0), nightDifferential: d(0) },
  contributions: d(30000),
  // 400,000 + 5,000 − 30,000 contributions + 10,000 13th month over the cap
  taxable: d(385000),
  withheld: d(20000),
  previousTaxable: d(50000),
  previousWithheld: d(3000),
  taxDue: null,
};

describe("certificateLines", () => {
  it("splits gross compensation into its non-taxable and taxable parts", () => {
    const l = certificateLines(base);
    expect(l.grossComp.toFixed(2)).toBe("505000.00");
    expect(l.nonTaxable.toFixed(2)).toBe("120000.00");
    // Non-taxable: 90,000 13th month + 30,000 contributions, nothing else.
    expect(l.otherNonTaxable.toFixed(2)).toBe("0.00");
    expect(l.taxableThirteenth.toFixed(2)).toBe("10000.00");
    expect(l.taxableOther.toFixed(2)).toBe("375000.00");
    expect(l.grossTaxable.toFixed(2)).toBe("435000.00");
    expect(l.totalWithheld.toFixed(2)).toBe("23000.00");
  });

  it("puts other benefits past ₱90,000 with the 13th month in the taxable box (PAY-21)", () => {
    // Ramon: ₱80,000 13th month and a ₱60,000 bonus, in adjustments; ₱50,000 of it taxed.
    const l = certificateLines({ ...base, adjustments: d(60000), thirteenth: d(80000), otherBenefits: d(60000), taxable: d(420000) });
    expect(l.taxableThirteenth.toFixed(2)).toBe("50000.00");
    expect(l.otherNonTaxable.toFixed(2)).toBe("0.00");
    expect(l.taxableOther.toFixed(2)).toBe("370000.00");
  });

  it("adds a minimum wage earner's exempt boxes up to gross compensation (PAY-21)", () => {
    // 150,000 basic less 10,000 contributions, 6,000 holiday, 4,000 overtime.
    const exempt = { minimumWage: d(140000), holiday: d(6000), overtime: d(4000), nightDifferential: d(0) };
    const l = certificateLines({ ...base, minimumWageEarner: true, exempt, gross: d(160000), adjustments: d(0), thirteenth: d(12500), nonTaxableThirteenth: d(12500), contributions: d(10000), taxable: d(0) });
    expect(l.grossComp.toFixed(2)).toBe("172500.00");
    expect(l.nonTaxable.toFixed(2)).toBe("172500.00");
    // Every peso is in a named box, so nothing is left for "other".
    expect(l.otherNonTaxable.toFixed(2)).toBe("0.00");
    expect(l.taxableOther.toFixed(2)).toBe("0.00");
  });
});

describe("RemittanceDocument government loans (PAY-4, PAY-21)", () => {
  const header = { company: "Example ERP", registeredName: null, tin: null, address: null, zipCode: null, rdoCode: null, generated: "Nov 27, 2026", preparedBy: null, approvedBy: null };
  const line = { no: "AEP-2026-1", name: "Cruz, Lito", idNo: "34-1234567-8", gross: d(17000), employee: d(850), coveredByEmployer: d(0), employer: d(1700), ec: d(30), total: d(2580) };
  const text = async (loans?: Parameters<typeof RemittanceDocument>[0]["loans"]) => {
    const doc = RemittanceDocument({ agency: { name: "SSS", idLabel: "SSS no.", employerNoLabel: "SSS employer no.", ec: true }, month: "November 2026", employerNo: null, header, lines: [line], loans });
    const pdf = await getDocumentProxy(new Uint8Array(await renderToBuffer(doc)));
    return (await extractText(pdf, { mergePages: true })).text.replace(/\s+/g, " ");
  };

  it("lists each loan payment with what wasn't taken, and totals them", async () => {
    const t = await text([{ no: "AEP-2026-1", name: "Cruz, Lito", idNo: "34-1234567-8", loan: "SSS salary loan", taken: d(850), notTaken: d(350) }]);
    expect(t).toContain("SSS LOAN PAYMENTS");
    expect(t).toMatch(/SSS salary loan 850\.00 350\.00/);
    expect(t).toMatch(/TOTAL · 1 payment 850\.00 350\.00/);
  });

  it("has no loan section without loan payments", async () => {
    expect(await text()).not.toContain("LOAN PAYMENTS");
  });
});

describe("TimeRecordsSheetDocument (ATT-12)", () => {
  it("keeps every employee, the totals and the key on the pages it planned", async () => {
    const days = Array.from({ length: 16 }, (_, i) => ({ date: `2026-08-${16 + i}`, off: i % 7 === 0 }));
    const row = (name: string): SheetRow => ({ name, days: days.map((x) => (x.off ? { mark: "" } : { minutes: 426 })), hours: 426 * 13, late: 44, undertime: 0, overtime: 60 });
    const people = Array.from({ length: 120 }, (_, i) => ({ department: i < 70 ? "Production" : i < 119 ? "Sales" : null, row: row(`Surname${i}, Given`) }));
    const holidays = Array.from({ length: 8 }, (_, i) => ({ date: days[i].date, name: "Additional special non-working day" }));
    const pdf = await renderToBuffer(TimeRecordsSheetDocument({ company: "Example ERP", period: "August 16–31, 2026", printed: "Sept 1, 2026, 9:12 AM", notFinal: true, days, holidays, departments: sheetDepartments(people) }));
    const { totalPages, text } = await extractText(await getDocumentProxy(new Uint8Array(pdf)));
    // A page that ran over would add one that isn't in its own "of" count.
    text.forEach((page, i) => {
      expect(page).toContain(`Page ${i + 1} of ${totalPages}`);
      expect(page).toContain("Not final: cutoff not yet approved.");
      expect(page).toContain("Daily totals are rounded to the hour");
    });
    const all = text.join(" ");
    expect(people.every((p) => all.includes(p.row.name))).toBe(true);
    for (const words of ["Production (continued)", "70 employees", "49 employees", "No department", "1 employee "]) expect(all).toContain(words);
  });
});
