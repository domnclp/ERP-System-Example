import { describe, expect, it } from "vitest";
import { remittanceFigures } from "./contributions";
import type { Placement } from "./form-placements";
import { peso } from "./money";
import { rf1Placements, type Rf1Input, type Rf1Row } from "./rf1-form";

const shares = (sss: number, philhealth: number, pagibig: number) => ({ sss, philhealth, pagibig });

// PhilHealth: ₱500 taken from pay, ₱500 from the employer.
const sent = remittanceFigures([{ ...shares(500, 500, 200), employer: { ...shares(1000, 500, 200), ec: 10 } }]);

const row = (employee: Partial<Rf1Row["employee"]> = {}, more: Partial<Rf1Row> = {}): Rf1Row => ({
  employee: {
    last_name: "Peña",
    first_name: "Juan Carlos",
    middle_name: "Santos",
    name_extension: "Jr.",
    birth_date: "1990-03-07",
    hire_date: "2020-01-06",
    separated_on: null,
    sss_no: "34-1234567-8",
    philhealth_no: "12-345678901-2",
    pagibig_no: "1234-5678-9012",
    ...employee,
  },
  sex: "male",
  covered: true,
  gross: peso(20000),
  philhealthBase: peso(20000),
  sent,
  ...more,
});

const input: Rf1Input = {
  month: "2026-11-01",
  rows: [row()],
  employer: {
    philhealthNo: "01-234567890-1",
    tin: "987-654-321-000",
    name: "Example ERP",
    address: "12 Sumulong Hwy, Sample City",
    zipCode: "1000",
    phone: "(02) 8123 4567",
    email: "payroll@example.com",
  },
  preparedBy: "Ana Reyes",
  signer: { name: "Maria Santos", title: "Proprietress" },
  remitted: null,
};

const at = (page: Placement[] | undefined, item: string) => (page ?? []).filter((p) => p.item === item).map((p) => p.text);
const one = (page: Placement[] | undefined, item: string) => at(page, item).join("");

describe("rf1Placements", () => {
  it("fills the employer header, employer type Private, report type Regular and the period", () => {
    const [page] = rf1Placements(input);
    expect(one(page, "1 PhilHealth no.")).toBe("012345678901");
    // The form has nine TIN boxes: no branch code.
    expect(one(page, "1 TIN")).toBe("987654321");
    expect(one(page, "2 name")).toBe("EXAMPLE ERP");
    expect(one(page, "2 address")).toBe("12 SUMULONG HWY, SAMPLE CITY 1000");
    expect(one(page, "2 phone")).toBe("(02) 8123 4567");
    expect(one(page, "2 email")).toBe("payroll@example.com");
    expect(at(page, "3 private")).toEqual(["X"]);
    expect(at(page, "4 regular")).toEqual(["X"]);
    expect(one(page, "5 period")).toBe("11-2026");
  });

  it("gives an employee with a PIN only the PIN, salary and shares", () => {
    const [page] = rf1Placements(input);
    expect(one(page, "6 PIN 1")).toBe("123456789012");
    for (const item of ["7 last name 1", "7 first name 1", "7 name extension 1", "7 middle name 1", "8 birth date 1", "8 sex 1"]) expect(at(page, item), item).toEqual([]);
    expect(one(page, "9 salary 1")).toBe("20,000.00");
    expect(one(page, "10 PS 1")).toBe("500.00");
    expect(one(page, "10 ES 1")).toBe("500.00");
  });

  it("fills the name, birth date and sex of an employee with no PIN, in capitals", () => {
    const [page] = rf1Placements({ ...input, rows: [row({ philhealth_no: null })] });
    expect(at(page, "6 PIN 1")).toEqual([]);
    expect(one(page, "7 last name 1")).toBe("PEÑA");
    expect(one(page, "7 first name 1")).toBe("JUAN CARLOS");
    expect(one(page, "7 name extension 1")).toBe("JR.");
    expect(one(page, "7 middle name 1")).toBe("SANTOS");
    expect(at(page, "8 birth date 1")).toEqual(["03", "07", "1990"]);
    expect(one(page, "8 sex 1")).toBe("M");
  });

  it("uses the salary the PhilHealth premium was worked out on, or gross pay before it was saved", () => {
    const [page] = rf1Placements({ ...input, rows: [row({}, { philhealthBase: null, gross: peso(18500) })] });
    expect(one(page, "9 salary 1")).toBe("18,500.00");
  });

  it("writes the status the EPRS file uses, with its effectivity date", () => {
    const [page] = rf1Placements({
      ...input,
      rows: [
        row({ hire_date: "2026-11-09" }),
        row({ separated_on: "2026-11-20" }),
        row({}, { gross: peso(0) }),
        row(),
      ],
    });
    expect(one(page, "11 status 1")).toBe("NH");
    expect(at(page, "11 effectivity 1")).toEqual(["11", "09", "2026"]);
    expect(one(page, "11 status 2")).toBe("S");
    expect(at(page, "11 effectivity 2")).toEqual(["11", "20", "2026"]);
    expect(one(page, "11 status 3")).toBe("NE");
    expect(at(page, "11 effectivity 3")).toEqual(["11", "01", "2026"]);
    // Active: no status.
    expect(at(page, "11 status 4")).toEqual([]);
    expect(at(page, "11 effectivity 4")).toEqual([]);
  });

  it("puts 10 employees a page, with each page's count and subtotal and the grand total on the last page", () => {
    const pages = rf1Placements({ ...input, rows: Array.from({ length: 11 }, () => row()) });
    expect(pages).toHaveLength(2);
    const [first, second] = pages;
    expect(one(first, "6 PIN 10")).toBe("123456789012");
    expect(one(second, "6 PIN 1")).toBe("123456789012");
    expect(at(second, "6 PIN 2")).toEqual([]);
    expect(one(first, "12 employees")).toBe("10");
    expect(one(second, "12 employees")).toBe("1");
    expect(one(first, "14 subtotal PS")).toBe("5,000.00");
    expect(one(first, "14 subtotal ES")).toBe("5,000.00");
    expect(one(first, "14 subtotal")).toBe("10,000.00");
    expect(one(second, "14 subtotal")).toBe("1,000.00");
    expect(at(first, "14 grand total PS")).toEqual([]);
    expect(one(second, "14 grand total PS")).toBe("5,500.00");
    expect(one(second, "14 grand total ES")).toBe("5,500.00");
  });

  it("leaves off contractual pay listed only for a loan", () => {
    const [page] = rf1Placements({ ...input, rows: [row({ last_name: "Loan" }, { covered: false, philhealthBase: null }), row()] });
    expect(one(page, "6 PIN 1")).toBe("123456789012");
    expect(at(page, "6 PIN 2")).toEqual([]);
    expect(one(page, "12 employees")).toBe("1");
    expect(one(page, "13 employees")).toBe("1");
  });

  it("leaves the payment details blank before the remittance is recorded", () => {
    const [page] = rf1Placements(input);
    expect(one(page, "13 period")).toBe("11-2026");
    expect(one(page, "13 employees")).toBe("1");
    for (const item of ["13 remitted amount", "13 receipt", "13 transaction date"]) expect(at(page, item), item).toEqual([]);
  });

  it("fills the payment details from the recorded remittance, with the list's total as the amount", () => {
    const pages = rf1Placements({ ...input, rows: Array.from({ length: 11 }, () => row()), remitted: { paidOn: "2026-12-10", referenceNo: "PAR-0012345" } });
    for (const page of pages) {
      expect(one(page, "13 remitted amount")).toBe("11,000.00");
      expect(one(page, "13 receipt")).toBe("PAR-0012345");
      expect(one(page, "13 transaction date")).toBe("12-10-2026");
      expect(one(page, "13 employees")).toBe("11");
    }
  });

  it("prints Prepared by and the certification's name and title, and leaves signatures and dates blank", () => {
    const [page] = rf1Placements(input);
    expect(one(page, "15 prepared by")).toBe("ANA REYES");
    expect(one(page, "16 name")).toBe("MARIA SANTOS");
    expect(one(page, "16 title")).toBe("PROPRIETRESS");
    expect(page!.filter((p) => /date/i.test(p.item) && !p.item.startsWith("8") && !p.item.startsWith("13"))).toEqual([]);
  });

  it("leaves out boxes with nothing in them", () => {
    const [page] = rf1Placements({
      ...input,
      employer: { philhealthNo: null, tin: null, name: null, address: null, zipCode: null, phone: null, email: null },
      preparedBy: null,
      signer: { name: null, title: null },
    });
    for (const item of ["1 PhilHealth no.", "1 TIN", "2 name", "2 address", "2 phone", "2 email", "15 prepared by", "16 name", "16 title"]) expect(at(page, item), item).toEqual([]);
  });
});
