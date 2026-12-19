import { describe, expect, it } from "vitest";
import { remittanceFigures } from "./contributions";
import type { Placement } from "./form-placements";
import { r3Placements, type R3Input, type R3Row } from "./r3-form";

// SSS: employee share, employer share and EC for one month.
const sss = (employee: number, employer: number, ec: number) =>
  remittanceFigures([{ sss: employee, philhealth: 0, pagibig: 0, employer: { sss: employer, philhealth: 0, pagibig: 0, ec } }]);

const row = (employee: Partial<R3Row["employee"]> = {}, sent = sss(1000, 2000, 30)): R3Row => ({
  employee: {
    id: "e1",
    last_name: "Peña",
    first_name: "Juan Carlos",
    middle_name: "Santos",
    name_extension: "Jr.",
    sss_no: "34-1234567-8",
    separated_on: null,
    ...employee,
  },
  sent,
});

const months = (rows: R3Row[]): R3Input["months"] => [
  { rows, remitted: null },
  { rows, remitted: null },
  { rows, remitted: null },
];

const input: R3Input = {
  quarterEnd: "2026-12-01",
  months: months([row()]),
  employer: {
    sssNo: "03-1234567-8-000",
    name: "Example ERP",
    address: "12 Sumulong Hwy, Sample City",
    zipCode: "1000",
    phone: "(02) 8123 4567",
  },
  signer: { name: "Maria Santos", title: "Proprietress" },
};

const at = (page: Placement[] | undefined, item: string) => (page ?? []).filter((p) => p.item === item).map((p) => p.text);
const one = (page: Placement[] | undefined, item: string) => at(page, item).join("");

// Twenty employees, named so they sort A01, A02 and so on.
const many = (n: number) => Array.from({ length: n }, (_, i) => row({ id: `e${i + 1}`, last_name: `A${String(i + 1).padStart(2, "0")}` }));

describe("r3Placements", () => {
  it("fills the employer header, employer type Regular, the quarter ending and the signer", () => {
    const [page] = r3Placements(input);
    expect(one(page, "employer ID no.")).toBe("0312345678000");
    expect(one(page, "registered employer name")).toBe("EXAMPLE ERP");
    expect(one(page, "tel. no.")).toBe("(02) 8123 4567");
    expect(one(page, "address")).toBe("12 SUMULONG HWY, SAMPLE CITY 1000");
    expect(at(page, "regular")).toHaveLength(1);
    expect(at(page, "household")).toEqual([]);
    expect(one(page, "quarter ending")).toBe("122026");
    expect(one(page, "certified by")).toBe("MARIA SANTOS");
    expect(one(page, "designation")).toBe("PROPRIETRESS");
  });

  it("puts the quarter's three months on one row, with the name extension after the surname", () => {
    const [page] = r3Placements({
      ...input,
      months: [
        { rows: [row({}, sss(500, 1000, 10))], remitted: null },
        { rows: [row({}, sss(600, 1200, 10))], remitted: null },
        { rows: [row({}, sss(700, 1400, 30))], remitted: null },
      ],
    });
    expect(one(page, "SS number 1")).toBe("3412345678");
    expect(one(page, "surname 1")).toBe("PEÑA JR.");
    expect(one(page, "given name 1")).toBe("JUAN CARLOS");
    expect(one(page, "MI 1")).toBe("S.");
    expect(one(page, "SS 1st month 1")).toBe("1500");
    expect(one(page, "SS 2nd month 1")).toBe("1800");
    expect(one(page, "SS 3rd month 1")).toBe("2100");
    expect(one(page, "EC 1st month 1")).toBe("10");
    expect(one(page, "EC 2nd month 1")).toBe("10");
    expect(one(page, "EC 3rd month 1")).toBe("30");
  });

  it("prints SS as the employee and employer shares together, MPF included", () => {
    // MSC ₱35,000: ₱1,750 and ₱3,500, of which the MPF part is ₱750 and ₱1,500.
    const [page] = r3Placements({ ...input, months: months([row({}, sss(1750, 3500, 30))]) });
    expect(one(page, "SS 1st month 1")).toBe("5250");
    expect(one(page, "EC 1st month 1")).toBe("30");
  });

  it("leaves a month blank for an employee not on that month's list", () => {
    const [page] = r3Placements({
      ...input,
      months: [
        { rows: [], remitted: null },
        { rows: [row()], remitted: null },
        { rows: [row()], remitted: null },
      ],
    });
    expect(at(page, "SS 1st month 1")).toEqual([]);
    expect(at(page, "EC 1st month 1")).toEqual([]);
    expect(one(page, "SS 2nd month 1")).toBe("3000");
  });

  it("prints an amount with centavos in full", () => {
    const [page] = r3Placements({ ...input, months: months([row({}, sss(1000.5, 2000, 30))]) });
    expect(one(page, "SS 1st month 1")).toBe("3,000.50");
  });

  it("shows the separation date of an employee who left in the quarter", () => {
    const [page] = r3Placements({
      ...input,
      months: months([row({ id: "a", last_name: "Abad", separated_on: "2026-11-20" }), row({ id: "b", last_name: "Bautista", separated_on: "2026-09-30" })]),
    });
    expect(one(page, "separation date 1")).toBe("11202026");
    expect(at(page, "separation date 2")).toEqual([]);
  });

  it("merges the months by employee, sorted by last name, and leaves off anyone with no SSS", () => {
    const [page] = r3Placements({
      ...input,
      months: [
        { rows: [row({ id: "z", last_name: "Zamora" })], remitted: null },
        { rows: [row({ id: "a", last_name: "Abad" }), row({ id: "z", last_name: "Zamora" })], remitted: null },
        { rows: [row({ id: "l", last_name: "Loan" }, sss(0, 0, 0))], remitted: null },
      ],
    });
    expect(one(page, "surname 1")).toBe("ABAD JR.");
    expect(one(page, "surname 2")).toBe("ZAMORA JR.");
    expect(at(page, "surname 3")).toEqual([]);
  });

  it("writes Nothing follows on the line after the last employee", () => {
    const [two] = r3Placements({ ...input, months: months(many(2)) });
    const [three] = r3Placements({ ...input, months: months(many(3)) });
    const nothing = two!.find((p) => p.item === "nothing follows");
    expect(nothing?.text).toBe("NOTHING FOLLOWS");
    // On line 3, where a third employee's name would go.
    expect(nothing?.y).toBe(three!.find((p) => p.item === "surname 3")?.y);
    expect(at(three, "nothing follows")).toHaveLength(1);
  });

  it("puts 15 employees a page, with each page's totals and the grand total on the last page", () => {
    const pages = r3Placements({ ...input, months: months(many(16)) });
    expect(pages).toHaveLength(2);
    const [first, second] = pages;
    expect(one(first, "surname 15")).toBe("A15 JR.");
    expect(one(second, "surname 1")).toBe("A16 JR.");
    // A full page has no line left for Nothing follows.
    expect(at(first, "nothing follows")).toEqual([]);
    expect(at(second, "nothing follows")).toEqual(["NOTHING FOLLOWS"]);
    expect(one(first, "page total SS 1st month")).toBe("45000");
    expect(one(first, "page total EC 3rd month")).toBe("450");
    expect(one(second, "page total SS 1st month")).toBe("3000");
    expect(at(first, "grand total SS 1st month")).toEqual([]);
    expect(one(second, "grand total SS 1st month")).toBe("48,000.00");
    expect(one(second, "grand total EC 1st month")).toBe("480.00");
    expect(one(second, "grand total 1st month")).toBe("48,480.00");
    expect(one(first, "page")).toBe("1");
    expect(one(second, "page")).toBe("2");
    expect(one(first, "of pages")).toBe("2");
  });

  it("fills a month's payment details from its recorded remittance, and leaves them blank without one", () => {
    const [page] = r3Placements({
      ...input,
      months: [
        { rows: [row()], remitted: { paidOn: "2026-11-10", referenceNo: "SBR-0001" } },
        { rows: [row()], remitted: null },
        { rows: [row()], remitted: { paidOn: "2027-01-12", referenceNo: "SBR-0003" } },
      ],
    });
    expect(one(page, "TR/SBR no. 1st month")).toBe("SBR-0001");
    expect(one(page, "date paid 1st month")).toBe("11-10-2026");
    expect(one(page, "amount paid 1st month")).toBe("3,030.00");
    for (const item of ["TR/SBR no. 2nd month", "date paid 2nd month", "amount paid 2nd month"]) expect(at(page, item), item).toEqual([]);
    expect(one(page, "grand total 2nd month")).toBe("3,030.00");
    expect(one(page, "TR/SBR no. 3rd month")).toBe("SBR-0003");
  });

  it("keeps a recorded remittance's details for a month with no SSS on the form", () => {
    const [page] = r3Placements({ ...input, months: [{ rows: [], remitted: { paidOn: "2026-11-10", referenceNo: "SBR-0001" } }, ...input.months.slice(1)] });
    expect(at(page, "grand total 1st month")).toEqual([]);
    expect(one(page, "TR/SBR no. 1st month")).toBe("SBR-0001");
    expect(one(page, "date paid 1st month")).toBe("11-10-2026");
  });
});
