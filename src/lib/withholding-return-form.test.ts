import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import type { Placement } from "./form-placements";
import { peso } from "./money";
import { withholdingReturn } from "./withholding-return";
import { withholdingReturnPlacements, type WithholdingReturnFormInput } from "./withholding-return-form";

// One cutoff in November at ₱100,000, ₱25,000 tax withheld, and a ₱1,234,567.89 one in October.
const slip = { gross: "100000.00", basicPay: "100000.00", adjustmentTotal: "0.00", sss: "0", philhealth: "0", pagibig: "0", withholdingTax: "25000.00", taxablePay: "100000.00" };
const november = withholdingReturn("2026-11-01", [
  { payslips: [{ ...slip, payMonth: "2026-10-01" }, { ...slip, payMonth: "2026-11-01" }], thirteenthMonthPayment: null },
]);

const input: WithholdingReturnFormInput = {
  month: "2026-11-01",
  items: november.items,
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

const at = (page: Placement[] | undefined, item: string) => (page ?? []).filter((p) => p.item === item);
const one = (page: Placement[] | undefined, item: string) => at(page, item).map((p) => p.text).join("");
// An amount as the form's cells hold it: the pesos' digits, then the two centavo digits.
const cellsOf = (v: Decimal) => v.toFixed(2).replace(".", "");

describe("withholdingReturnPlacements", () => {
  it("is the form's two pages", () => {
    expect(withholdingReturnPlacements(input)).toHaveLength(2);
  });

  it("prints items 14 to 36 as the tab's withholding return has them", () => {
    const [page] = withholdingReturnPlacements(input);
    expect(november.items.map((i) => i.no)).toEqual(Array.from({ length: 23 }, (_, i) => i + 14));
    for (const i of november.items) expect(one(page, String(i.no)), `item ${i.no}`).toBe(cellsOf(i.amount));
    expect(one(page, "14")).toBe("10000000");
    expect(one(page, "25")).toBe("2500000");
  });

  it("prints the ₱0 adjustments and penalties", () => {
    const [page] = withholdingReturnPlacements(input);
    for (const no of [26, 28, 29, 30, 32, 33, 34, 35]) expect(one(page, String(no)), `item ${no}`).toBe("000");
  });

  it("puts one digit in each cell, the pesos right-aligned before the decimal column", () => {
    const items = november.items.map((i) => (i.no === 14 ? { ...i, amount: peso("1234567.89") } : i));
    const [page] = withholdingReturnPlacements({ ...input, items });
    const cells = at(page, "14");
    expect(cells.map((p) => p.text)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(cells.every((p) => p.align === "center")).toBe(true);
    expect(new Set(cells.map((p) => p.y)).size).toBe(1);
    // The last peso digit sits left of the decimal column and the centavos right of it.
    const decimal = 555.1;
    expect(cells[6]!.x).toBeLessThan(decimal);
    expect(cells[7]!.x).toBeGreaterThan(decimal);
  });

  it("fills Part I: the month, TIN with branch code, RDO code, name, address, ZIP code, contact, email and category Private", () => {
    const [page] = withholdingReturnPlacements(input);
    expect(one(page, "1 month")).toBe("112026");
    expect(one(page, "6 TIN")).toBe("12345678900000");
    expect(one(page, "7 RDO code")).toBe("046");
    expect(one(page, "8 name")).toBe("EXAMPLEERP");
    expect(at(page, "8 name")).toHaveLength("EXAMPLE ERP".length - 1);
    expect(one(page, "9 address")).toBe("12SUMULONGHIGHWAY,BARANGAYDELAPAZ,SAMPLECITY");
    expect(one(page, "9A ZIP code")).toBe("1000");
    expect(one(page, "10 contact number")).toBe("0281234567");
    expect(one(page, "12 email")).toBe("PAYROLL@COMPANY.EXAMPLE");
    expect(at(page, "11 private")).toHaveLength(1);
  });

  it("wraps the address over its two lines at a space", () => {
    const [page] = withholdingReturnPlacements(input);
    const address = at(page, "9 address");
    const lines = [...new Set(address.map((p) => p.y))].map((y) => address.filter((p) => p.y === y));
    expect(lines.map((l) => l.map((p) => p.text).join(""))).toEqual(["12SUMULONGHIGHWAY,BARANGAYDELAPAZ,", "SAMPLECITY"]);
  });

  it("prints an address too long for its cells across the first line, shrunk to fit", () => {
    const [page] = withholdingReturnPlacements({ ...input, employer: { ...input.employer, address: "Unit 1234, Tower A, 56 Marcos Highway corner Sumulong Highway, Barangay Mayamot, Sample City" } });
    const address = at(page, "9 address");
    expect(address).toHaveLength(1);
    expect(address[0]!.text).toBe("UNIT 1234, TOWER A, 56 MARCOS HIGHWAY CORNER SUMULONG HIGHWAY, BARANGAY MAYAMOT, SAMPLE CITY");
    expect(address[0]!.maxWidth).toBeGreaterThan(500);
  });

  it("takes the first contact number when there are several", () => {
    const [page] = withholdingReturnPlacements({ ...input, employer: { ...input.employer, phone: "0917 123 4567 / (02) 8123 4567" } });
    expect(one(page, "10 contact number")).toBe("09171234567");
  });

  it("marks taxes withheld Yes, or No in a month with none", () => {
    const [page] = withholdingReturnPlacements(input);
    expect(at(page, "3 yes")).toHaveLength(1);
    expect(at(page, "3 no")).toEqual([]);
    const none = november.items.map((i) => (i.no === 25 ? { ...i, amount: peso(0) } : i));
    const [quiet] = withholdingReturnPlacements({ ...input, items: none });
    expect(at(quiet, "3 yes")).toEqual([]);
    expect(at(quiet, "3 no")).toHaveLength(1);
  });

  it("prints the BIR 2316 signer's name and title on the declaration", () => {
    const [page] = withholdingReturnPlacements(input);
    expect(one(page, "signer")).toBe("MARIA SANTOS, PROPRIETRESS");
  });

  it("fills page 2's TIN and name, and leaves Schedule I blank", () => {
    const [, page2] = withholdingReturnPlacements(input);
    expect(one(page2, "TIN")).toBe("12345678900000");
    expect(one(page2, "name")).toBe("EXAMPLEERP");
    expect(new Set(page2!.map((p) => p.item))).toEqual(new Set(["TIN", "name"]));
  });

  it("leaves out what the Employer page doesn't have", () => {
    const empty = { tin: null, rdoCode: null, name: null, address: null, zipCode: null, phone: null, email: null };
    const [page, page2] = withholdingReturnPlacements({ ...input, employer: empty, signer: { name: null, title: null } });
    const items = new Set(page!.map((p) => p.item));
    for (const item of ["6 TIN", "7 RDO code", "8 name", "9 address", "9A ZIP code", "10 contact number", "12 email", "signer"]) expect(items.has(item), item).toBe(false);
    expect(page2).toEqual([]);
  });
});
