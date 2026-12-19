import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { certificatePlacements, FORM_BOXES, type CertificateFormInput } from "./certificate-form";
import { formAmount } from "./form-placements";

const d = (v: number) => new Decimal(v);
const input: CertificateFormInput = {
  year: 2026,
  page: {
    no: "EMP-0001",
    name: "Cruz, Ana Bautista",
    tin: "123-456-789",
    address: "12 Sumulong Hwy, Sample City",
    birthDate: "1990-04-07",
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
    taxable: d(385000),
    withheld: d(20000),
    previousTaxable: d(0),
    previousWithheld: d(0),
    taxDue: d(20000),
  },
  hireDate: "2019-06-01",
  separatedOn: null,
  contactNumber: "0917 123 4567",
  rdoCode: "046",
  zipCode: "1000",
  employer: { name: "Example ERP", tin: "987-654-321-000", address: "Sample City", zipCode: "1000" },
  signer: { name: "Maria Santos", title: "Proprietress" },
  dated: null,
};

const at = (placements: ReturnType<typeof certificatePlacements>, item: string) => placements.filter((p) => p.item === item);
// The digits a comb box got, left to right.
const digits = (placements: ReturnType<typeof certificatePlacements>, item: string) => at(placements, item).map((p) => p.text).join("");

describe("certificatePlacements", () => {
  const p = certificatePlacements(input);

  it("puts each amount right-aligned in its measured box, formatted as the form shows it", () => {
    const amounts: [string, keyof typeof FORM_BOXES, string][] = [
      ["19", 19, "505,000.00"], // 400,000 + 5,000 + 100,000
      ["20", 20, "120,000.00"],
      ["21", 21, "385,000.00"],
      ["23", 23, "385,000.00"],
      ["24", 24, "20,000.00"],
      ["25A", "25A", "20,000.00"],
      ["26", 26, "20,000.00"],
      ["28", 28, "20,000.00"],
      ["34", 34, "90,000.00"],
      ["36", 36, "30,000.00"],
      ["38", 38, "120,000.00"],
      ["39", 39, "375,000.00"],
      ["48", 48, "10,000.00"],
      ["52", 52, "385,000.00"],
    ];
    for (const [item, key, text] of amounts) {
      const box = FORM_BOXES[key] as { x: number; y: number; w: number };
      expect(at(p, item), item).toEqual([{ item, x: box.x + box.w - 3, y: box.y + 4.5, text, align: "right" }]);
    }
  });

  it("leaves out blank boxes: detail lines at ₱0, a previous employer with nothing, no minimum wage", () => {
    for (const item of ["9", "10", "11", "22", "25B", "29", "30", "31", "32", "35", "37", "53 date"]) expect(at(p, item), item).toEqual([]);
  });

  it("prints the summary at ₱0 and leaves out a tax due not yet worked out", () => {
    const empty = certificatePlacements({ ...input, page: { ...input.page, gross: d(0), adjustments: d(0), thirteenth: d(0), nonTaxableThirteenth: d(0), contributions: d(0), taxable: d(0), withheld: d(0), taxDue: null } });
    expect(at(empty, "19")[0]?.text).toBe("0.00");
    expect(at(empty, "52")[0]?.text).toBe("0.00");
    expect(at(empty, "24")).toEqual([]);
  });

  it("fills the TIN, year, period and birth date one digit per cell", () => {
    expect(digits(p, "1")).toBe("2026");
    expect(digits(p, "2 from") + digits(p, "2 to")).toBe("01011231");
    expect(digits(p, "3")).toBe("12345678900000"); // no branch code: the head office
    expect(digits(p, "12")).toBe("98765432100000");
    expect(digits(p, "7")).toBe("04071990");
    expect(digits(p, "8")).toBe("09171234567");
    expect(digits(p, "14A")).toBe("1000");
    // Each digit centred in its cell: the year's first cell runs from 124.78 to 141.91.
    expect(at(p, "1")[0]).toEqual({ item: "1", x: (124.78 + 141.91) / 2, y: 826.6 + 4.5, text: "2", align: "center" });
  });

  it("prints names and addresses from the left of their box, and the signer's name and title", () => {
    expect(at(p, "4")).toEqual([{ item: "4", x: 42.2 + 3, y: 772.5 + 4.5, text: "Cruz, Ana Bautista", align: "left", maxWidth: 211.4 - 6 }]);
    expect(at(p, "13")[0]?.text).toBe("Example ERP");
    expect(at(p, "53")[0]?.text).toBe("Maria Santos, Proprietress");
    expect(at(p, "54")[0]?.text).toBe("Cruz, Ana Bautista");
    expect(at(p, "15")).toHaveLength(1); // Main employer
  });

  it("leaves out a missing TIN, a signer not set, and a contact number that doesn't fit", () => {
    const q = certificatePlacements({ ...input, page: { ...input.page, tin: null }, signer: { name: null, title: null }, contactNumber: "+63 917 123 4567" });
    expect(at(q, "3")).toEqual([]);
    expect(at(q, "53")).toEqual([]);
    expect(at(q, "8")).toEqual([]);
  });

  it("fills a minimum wage earner's boxes (B3 as built)", () => {
    const q = certificatePlacements({
      ...input,
      page: {
        ...input.page,
        minimumWageEarner: true,
        statutoryMinimumWage: { perDay: d(645), perMonth: d(16770) },
        exempt: { minimumWage: d(150000), holiday: d(8000), overtime: d(2500.5), nightDifferential: d(300) },
      },
    });
    expect(at(q, "11")[0]?.text).toBe("X");
    expect(at(q, "9")[0]?.text).toBe("645.00");
    expect(at(q, "10")[0]?.text).toBe("16,770.00");
    expect([29, 30, 31, 32].map((i) => at(q, String(i))[0]?.text)).toEqual(["150,000.00", "8,000.00", "2,500.50", "300.00"]);
  });

  it("fills the employee's RDO code (box 5) and ZIP code (box 6A), an RDO code to three digits", () => {
    expect(digits(p, "5")).toBe("046");
    expect(digits(p, "6A")).toBe("1000");
    // The ZIP code's first cell runs from 261.42 to 272.98.
    expect(at(p, "6A")[0]).toEqual({ item: "6A", x: (261.42 + 272.98) / 2, y: 744.5 + 4.5, text: "1", align: "center" });
    const q = certificatePlacements({ ...input, rdoCode: "46", zipCode: null });
    expect(digits(q, "5")).toBe("046");
    expect(at(q, "6A")).toEqual([]);
    expect(at(certificatePlacements({ ...input, rdoCode: null }), "5")).toEqual([]);
  });

  it("covers a leaver's part of the year and dates it on their final pay day", () => {
    const q = certificatePlacements({ ...input, hireDate: "2026-03-16", separatedOn: "2026-09-30", dated: "2026-10-15" });
    expect(digits(q, "2 from") + digits(q, "2 to")).toBe("03160930");
    expect(digits(q, "53 date")).toBe("10152026");
  });
});

describe("formAmount", () => {
  it("separates thousands and keeps two decimals, without the peso sign", () => {
    expect(formAmount(d(1234567.891))).toBe("1,234,567.89");
    expect(formAmount(d(0))).toBe("0.00");
  });
});
