import { renderToBuffer } from "@react-pdf/renderer";
import Decimal from "decimal.js";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { certificateLines, RemittanceDocument, type CertificatePage } from "./reports";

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
  const header = { company: "Acme Enterprises", registeredName: null, tin: null, address: null, zipCode: null, rdoCode: null, generated: "Nov 27, 2026", preparedBy: null, approvedBy: null };
  const line = { no: "AEP-2026-1", name: "Cruz, Lito", idNo: "34-1234567-8", gross: d(17000), employee: d(850), paidByEmployer: d(0), employer: d(1700), ec: d(30), total: d(2580) };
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
