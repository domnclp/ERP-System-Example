import { describe, expect, it } from "vitest";
import { annualReturnPlacements, type AnnualReturnFormInput } from "./annual-return-form";
import type { Placement } from "./form-placements";
import { peso } from "./money";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// ₱1,000 withheld each month and ₱12,345.67 in December; January to November filed, December not yet.
const input: AnnualReturnFormInput = {
  year: 2026,
  withheld: [...Array.from({ length: 11 }, () => peso(1000)), peso("12345.67")],
  filed: [...Array.from({ length: 11 }, (_, i) => ({ filedOn: `2026-${String(i + 2).padStart(2, "0")}-10`, referenceNo: `EROR-${i + 1}` })), null],
  refundedOn: null,
  employer: {
    tin: "123-456-789-00000",
    rdoCode: "46",
    name: "Example ERP",
    address: "12 Sumulong Highway, Barangay Dela Paz, Sample City",
    zipCode: "1000",
    phone: "(02) 8123 4567",
    email: "payroll@company.example",
  },
  signer: { name: "Maria Santos", title: "Proprietress" },
};

const at = (page: Placement[], item: string) => page.filter((p) => p.item === item);
const one = (page: Placement[], item: string) => at(page, item).map((p) => p.text).join("");
const items = (page: Placement[]) => new Set(page.map((p) => p.item));

describe("annualReturnPlacements", () => {
  it("prints the year and leaves the amended return and sheets attached blank", () => {
    const page = annualReturnPlacements(input);
    expect(one(page, "1 year")).toBe("26");
    for (const item of items(page)) expect(item).not.toMatch(/^(2|3) /);
  });

  it("fills Part I: TIN with branch code, RDO code, name, address, ZIP code, category Private, top withholding agent No, contact and email", () => {
    const page = annualReturnPlacements(input);
    expect(one(page, "4 TIN")).toBe("12345678900000");
    expect(one(page, "5 RDO code")).toBe("046");
    expect(one(page, "6 name")).toBe("EXAMPLEERP");
    expect(one(page, "7 address")).toBe("12SUMULONGHIGHWAY,BARANGAYDELAPAZ,SAMPLECITY");
    expect(one(page, "7A ZIP code")).toBe("1000");
    expect(at(page, "8 private")).toHaveLength(1);
    expect(at(page, "8A no")).toHaveLength(1);
    expect(one(page, "9 contact number")).toBe("0281234567");
    expect(one(page, "10 email")).toBe("PAYROLL@COMPANY.EXAMPLE");
  });

  it("lists a filed month's date filed and reference number, its taxes withheld, ₱0 adjustment and penalties, and the total remitted", () => {
    const page = annualReturnPlacements(input);
    expect(one(page, "january date")).toBe("02/10/2026");
    expect(one(page, "january reference")).toBe("EROR-1");
    expect(one(page, "january withheld")).toBe("1,000.00");
    expect(one(page, "january adjustment")).toBe("0.00");
    expect(one(page, "january penalties")).toBe("0.00");
    expect(one(page, "january remitted")).toBe("1,000.00");
  });

  it("leaves the date and reference number blank for a month with no filing recorded, and still prints its figures", () => {
    const page = annualReturnPlacements(input);
    expect(at(page, "december date")).toEqual([]);
    expect(at(page, "december reference")).toEqual([]);
    expect(one(page, "december withheld")).toBe("12,345.67");
    expect(one(page, "december remitted")).toBe("12,345.67");
  });

  it("prints every month's row and leaves the drawee bank blank", () => {
    const page = annualReturnPlacements(input);
    for (const m of MONTHS) expect(at(page, `${m} withheld`), m).toHaveLength(1);
    for (const item of items(page)) expect(item).not.toMatch(/bank/);
  });

  it("totals the year's taxes withheld, adjustments, penalties and amounts remitted", () => {
    const page = annualReturnPlacements(input);
    expect(one(page, "total withheld")).toBe("23,345.67");
    expect(one(page, "total adjustment")).toBe("0.00");
    expect(one(page, "total penalties")).toBe("0.00");
    expect(one(page, "total remitted")).toBe("23,345.67");
  });

  it("marks item 11 No and leaves 11A blank when the year-end tax adjustment refunded nobody", () => {
    const page = annualReturnPlacements(input);
    expect(at(page, "11 no")).toHaveLength(1);
    expect(at(page, "11 yes")).toEqual([]);
    expect(at(page, "11A date")).toEqual([]);
  });

  it("marks item 11 Yes with December 16–31's pay day when the year-end tax adjustment refunded anyone", () => {
    const page = annualReturnPlacements({ ...input, refundedOn: "2026-12-29" });
    expect(at(page, "11 yes")).toHaveLength(1);
    expect(at(page, "11 no")).toEqual([]);
    expect(one(page, "11A date")).toBe("12292026");
  });

  it("leaves items 12 and 13 blank", () => {
    for (const item of items(annualReturnPlacements({ ...input, refundedOn: "2026-12-29" }))) expect(item).not.toMatch(/^1[23] /);
  });

  it("prints the BIR 2316 signer's name and title on the declaration", () => {
    expect(one(annualReturnPlacements(input), "signer")).toBe("MARIA SANTOS, PROPRIETRESS");
  });

  it("leaves out what the Employer page doesn't have", () => {
    const empty = { tin: null, rdoCode: null, name: null, address: null, zipCode: null, phone: null, email: null };
    const page = annualReturnPlacements({ ...input, employer: empty, signer: { name: null, title: null } });
    for (const item of ["4 TIN", "5 RDO code", "6 name", "7 address", "7A ZIP code", "9 contact number", "10 email", "signer"]) expect(items(page).has(item), item).toBe(false);
  });
});
