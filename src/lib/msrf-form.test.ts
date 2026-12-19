import { describe, expect, it } from "vitest";
import { remittanceFigures } from "./contributions";
import type { Placement } from "./form-placements";
import { peso } from "./money";
import { msrfPlacements, type MsrfInput, type MsrfRow } from "./msrf-form";

const shares = (sss: number, philhealth: number, pagibig: number) => ({ sss, philhealth, pagibig });

// Pag-IBIG: ₱200 taken from pay, ₱200 from the employer.
const sent = remittanceFigures([{ ...shares(500, 500, 200), employer: { ...shares(1000, 500, 200), ec: 10 } }]);

const row = (employee: Partial<MsrfRow["employee"]> = {}, more: Partial<MsrfRow> = {}): MsrfRow => ({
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
  covered: true,
  gross: peso(20000),
  contributionBase: peso(20500),
  philhealthBase: peso(20000),
  sent,
  ...more,
});

const input: MsrfInput = {
  month: "2026-11-01",
  rows: [row()],
  employer: {
    pagibigNo: "2010-1234-5678",
    name: "Example ERP",
    address: "12 Sumulong Hwy, Sample City",
    zipCode: "1000",
    phone: "(02) 8123 4567",
    email: "payroll@example.com",
  },
};

const at = (page: Placement[] | undefined, item: string) => (page ?? []).filter((p) => p.item === item).map((p) => p.text);
const one = (page: Placement[] | undefined, item: string) => at(page, item).join("");

describe("msrfPlacements", () => {
  it("fills the employer header", () => {
    const [page] = msrfPlacements(input);
    expect(one(page, "employer ID no.")).toBe("2010-1234-5678");
    expect(one(page, "employer name")).toBe("EXAMPLE ERP");
    expect(one(page, "employer address")).toBe("12 SUMULONG HWY, SAMPLE CITY 1000");
    expect(one(page, "contact number")).toBe("(02) 8123 4567");
    expect(one(page, "email address")).toBe("payroll@example.com");
  });

  it("fills a row: MID number, names in capitals, PERCOV, monthly compensation and both shares", () => {
    const [page] = msrfPlacements(input);
    expect(one(page, "MID no. 1")).toBe("1234-5678-9012");
    expect(one(page, "last name 1")).toBe("PEÑA");
    expect(one(page, "first name 1")).toBe("JUAN CARLOS");
    expect(one(page, "middle name 1")).toBe("SANTOS");
    expect(one(page, "PERCOV 1")).toBe("202611");
    expect(one(page, "monthly compensation 1")).toBe("20,500.00");
    expect(one(page, "EE share 1")).toBe("200.00");
    expect(one(page, "ER share 1")).toBe("200.00");
  });

  it("puts the name extension in its own box", () => {
    const [page] = msrfPlacements({ ...input, rows: [row(), row({ name_extension: null })] });
    expect(one(page, "name extension 1")).toBe("JR.");
    expect(one(page, "last name 1")).toBe("PEÑA");
    expect(at(page, "name extension 2")).toEqual([]);
  });

  it("cuts each name to the form's 20 characters", () => {
    const [page] = msrfPlacements({ ...input, rows: [row({ last_name: "Dela Cruz-Villanueva Santos", first_name: "Maria Concepcion Josefina", middle_name: "Ma" })] });
    expect(one(page, "last name 1")).toBe("DELA CRUZ-VILLANUEVA");
    expect(one(page, "first name 1")).toBe("MARIA CONCEPCION JOS");
    expect(one(page, "middle name 1")).toBe("MA");
  });

  it("uses gross pay as the monthly compensation when the month's base wasn't saved", () => {
    const [page] = msrfPlacements({ ...input, rows: [row({}, { contributionBase: null, gross: peso(18500) })] });
    expect(one(page, "monthly compensation 1")).toBe("18,500.00");
  });

  it("lists an employee with no MID number with the box blank", () => {
    const [page] = msrfPlacements({ ...input, rows: [row({ pagibig_no: null })] });
    expect(at(page, "MID no. 1")).toEqual([]);
    expect(one(page, "last name 1")).toBe("PEÑA");
  });

  it("leaves the MP2 account number, membership program and remarks blank", () => {
    const [page] = msrfPlacements(input);
    expect(page!.filter((p) => /MP2|program|remarks/i.test(p.item))).toEqual([]);
  });

  it("puts 12 employees a page, with the total remittance on the last page only", () => {
    const pages = msrfPlacements({ ...input, rows: Array.from({ length: 13 }, (_, i) => row({ last_name: `Name ${i + 1}` })) });
    expect(pages).toHaveLength(2);
    const [first, second] = pages;
    expect(one(first, "last name 12")).toBe("NAME 12");
    expect(one(second, "last name 1")).toBe("NAME 13");
    expect(at(second, "last name 2")).toEqual([]);
    expect(one(second, "employer name")).toBe("EXAMPLE ERP");
    expect(at(first, "total remittance")).toEqual([]);
    // 13 employees × (₱200 + ₱200).
    expect(one(second, "total remittance")).toBe("5,200.00");
  });

  it("leaves off contractual pay listed only for a loan", () => {
    const [page] = msrfPlacements({ ...input, rows: [row({ last_name: "Loan" }, { covered: false }), row()] });
    expect(one(page, "last name 1")).toBe("PEÑA");
    expect(at(page, "last name 2")).toEqual([]);
    expect(one(page, "total remittance")).toBe("400.00");
  });

  it("leaves off an employee with no Pag-IBIG share for the month", () => {
    const none = remittanceFigures([{ ...shares(0, 0, 0), employer: { ...shares(0, 0, 0), ec: 0 } }]);
    const [page] = msrfPlacements({ ...input, rows: [row({ last_name: "Leaver" }, { sent: none, contributionBase: peso(0) }), row()] });
    expect(one(page, "last name 1")).toBe("PEÑA");
    expect(at(page, "last name 2")).toEqual([]);
    expect(one(page, "total remittance")).toBe("400.00");
  });

  it("leaves out header boxes with nothing in them", () => {
    const [page] = msrfPlacements({ ...input, employer: { pagibigNo: null, name: null, address: null, zipCode: null, phone: null, email: null } });
    for (const item of ["employer ID no.", "employer name", "employer address", "contact number", "email address"]) expect(at(page, item), item).toEqual([]);
  });
});
