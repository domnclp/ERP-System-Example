import { describe, expect, it } from "vitest";
import type { Placement } from "./form-placements";
import { peso } from "./money";
import { stlrfPlacements, type StlrfInput, type StlrfLoan, type StlrfRow } from "./stlrf-form";

const loan = (kind: StlrfLoan["kind"], taken: number, more: Partial<StlrfLoan> = {}): StlrfLoan => ({
  id: `${kind}-${taken}`,
  kind,
  taken: peso(taken),
  notTaken: peso(0),
  applicationNo: "MPL-2026-000123",
  ...more,
});

const row = (employee: Partial<StlrfRow["employee"]> = {}, loans: StlrfLoan[] = [loan("pagibig_multi_purpose", 900)]): StlrfRow => ({
  employee: {
    last_name: "Peña",
    first_name: "Juan Carlos",
    middle_name: "Santos",
    name_extension: "Jr.",
    pagibig_no: "1234-5678-9012",
    ...employee,
  },
  loans,
});

const input: StlrfInput = {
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

describe("stlrfPlacements", () => {
  it("fills the employer header, with the employer ID's digits only as the form asks", () => {
    const [page] = stlrfPlacements(input);
    expect(one(page, "employer ID no.")).toBe("201012345678");
    expect(one(page, "employer name")).toBe("EXAMPLE ERP");
    expect(one(page, "employer address")).toBe("12 SUMULONG HWY, SAMPLE CITY 1000");
    expect(one(page, "contact number")).toBe("(02) 8123 4567");
    expect(one(page, "email address")).toBe("payroll@example.com");
  });

  it("fills a row: MID number in digits only, application number, names and the amount taken", () => {
    const [page] = stlrfPlacements(input);
    expect(one(page, "MID no. 1")).toBe("123456789012");
    expect(one(page, "application no. 1")).toBe("MPL-2026-000123");
    expect(one(page, "first name 1")).toBe("JUAN CARLOS");
    expect(one(page, "middle name 1")).toBe("SANTOS");
    expect(one(page, "amount 1")).toBe("900.00");
  });

  it("writes Ñ as N and the name extension without its period, as the form's guide asks", () => {
    const [page] = stlrfPlacements(input);
    expect(one(page, "last name 1")).toBe("PENA");
    expect(one(page, "name extension 1")).toBe("JR");
    const [plain] = stlrfPlacements({ ...input, rows: [row({ name_extension: null })] });
    expect(at(plain, "name extension 1")).toEqual([]);
  });

  it("leaves a blank application number and a missing MID number blank, and the remarks blank", () => {
    const [page] = stlrfPlacements({ ...input, rows: [row({ pagibig_no: null }, [loan("pagibig_multi_purpose", 900, { applicationNo: null })])] });
    expect(at(page, "application no. 1")).toEqual([]);
    expect(at(page, "MID no. 1")).toEqual([]);
    expect(one(page, "amount 1")).toBe("900.00");
    expect(page!.filter((p) => /remarks/i.test(p.item))).toEqual([]);
  });

  it("gives each loan kind its own pages, each with its loan type and total in the header", () => {
    const pages = stlrfPlacements({
      ...input,
      rows: [
        row({ last_name: "Aquino" }, [loan("pagibig_multi_purpose", 900), loan("pagibig_calamity", 500)]),
        row({ last_name: "Bautista" }, [loan("pagibig_multi_purpose", 450.5)]),
        row({ last_name: "Cruz" }, [loan("pagibig_calamity", 300)]),
      ],
    });
    expect(pages).toHaveLength(2);
    const [mpl, cal] = pages;
    expect(one(mpl, "loan type")).toBe("MULTI-PURPOSE LOAN (MPL)");
    expect(one(mpl, "total amount")).toBe("1,350.50");
    expect(one(mpl, "last name 1")).toBe("AQUINO");
    expect(one(mpl, "last name 2")).toBe("BAUTISTA");
    expect(at(mpl, "last name 3")).toEqual([]);
    expect(one(cal, "loan type")).toBe("CALAMITY LOAN (CAL)");
    expect(one(cal, "total amount")).toBe("800.00");
    expect(one(cal, "last name 1")).toBe("AQUINO");
    expect(one(cal, "amount 1")).toBe("500.00");
    expect(one(cal, "last name 2")).toBe("CRUZ");
    expect(one(cal, "employer name")).toBe("EXAMPLE ERP");
  });

  it("lists two loans of one kind on their own rows, each with its application number", () => {
    const [page] = stlrfPlacements({ ...input, rows: [row({}, [loan("pagibig_multi_purpose", 900, { applicationNo: "A1" }), loan("pagibig_multi_purpose", 300, { id: "second", applicationNo: "A2" })])] });
    expect(one(page, "application no. 1")).toBe("A1");
    expect(one(page, "application no. 2")).toBe("A2");
    expect(one(page, "amount 2")).toBe("300.00");
    expect(one(page, "total amount")).toBe("1,200.00");
  });

  it("leaves out what wasn't taken: only the amount taken prints, and a loan with nothing taken has no row", () => {
    const pages = stlrfPlacements({
      ...input,
      rows: [
        row({ last_name: "Short" }, [loan("pagibig_multi_purpose", 450, { notTaken: peso(450) })]),
        row({ last_name: "Nothing" }, [loan("pagibig_multi_purpose", 0, { notTaken: peso(900) }), loan("pagibig_calamity", 0, { notTaken: peso(500) })]),
      ],
    });
    expect(pages).toHaveLength(1);
    const [page] = pages;
    expect(one(page, "last name 1")).toBe("SHORT");
    expect(one(page, "amount 1")).toBe("450.00");
    expect(at(page, "last name 2")).toEqual([]);
    expect(one(page, "total amount")).toBe("450.00");
  });

  it("leaves out SSS loans", () => {
    const pages = stlrfPlacements({ ...input, rows: [row({}, [loan("sss_salary", 1200)])] });
    expect(pages).toEqual([]);
  });

  it("puts 14 loans a page, with the loan type and the kind's total on every page of it", () => {
    const pages = stlrfPlacements({ ...input, rows: Array.from({ length: 15 }, (_, i) => row({ last_name: `Name ${i + 1}` })) });
    expect(pages).toHaveLength(2);
    const [first, second] = pages;
    expect(one(first, "last name 14")).toBe("NAME 14");
    expect(one(second, "last name 1")).toBe("NAME 15");
    expect(at(second, "last name 2")).toEqual([]);
    for (const page of pages) {
      expect(one(page, "loan type")).toBe("MULTI-PURPOSE LOAN (MPL)");
      // 15 loans × ₱900.
      expect(one(page, "total amount")).toBe("13,500.00");
    }
  });

  it("leaves out header boxes with nothing in them", () => {
    const [page] = stlrfPlacements({ ...input, employer: { pagibigNo: null, name: null, address: null, zipCode: null, phone: null, email: null } });
    for (const item of ["employer ID no.", "employer name", "employer address", "contact number", "email address"]) expect(at(page, item), item).toEqual([]);
  });
});
