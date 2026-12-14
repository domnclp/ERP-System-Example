import { describe, expect, it } from "vitest";
import { eprsCsv, plainAgencyCsv, type AgencyFileRow } from "./agency-files";
import { remittanceFigures } from "./contributions";
import { peso } from "./money";

const shares = (sss: number, philhealth: number, pagibig: number) => ({ sss, philhealth, pagibig });

// Two cutoffs: the second couldn't take ₱100 of SSS, so the employer paid it.
const sent = remittanceFigures([
  { ...shares(300, 0, 200), employer: { ...shares(0, 0, 0), ec: 0 } },
  { ...shares(200, 500, 0), employer: { ...shares(1000, 500, 200), ec: 10 }, notTaken: shares(100, 0, 0) },
]);

const row = (employee: Partial<AgencyFileRow["employee"]> = {}, more: Partial<AgencyFileRow> = {}): AgencyFileRow => ({
  employee: {
    last_name: "Dela Cruz",
    first_name: "Juan Carlos",
    middle_name: "Santos",
    birth_date: "1990-03-07",
    hire_date: "2020-01-06",
    separated_on: null,
    sss_no: "34-1234567-8",
    philhealth_no: "12-345678901-2",
    pagibig_no: "1234-5678-9012",
    ...employee,
  },
  gross: peso(20000),
  philhealthBase: peso(15600),
  sent,
  ...more,
});

const lines = (csv: string) => csv.split("\r\n");

describe("plainAgencyCsv", () => {
  it("writes the SSS columns in order, with EC and the employer-paid part in the employee share", () => {
    expect(lines(plainAgencyCsv("sss", "2027-01-01", [row()]))).toEqual([
      "SSS number,Last name,First name,Middle name,Month,Employee share,Employer share,EC",
      "34-1234567-8,Dela Cruz,Juan Carlos,Santos,January 2027,600.00,1000.00,10.00",
    ]);
  });

  it("writes Pag-IBIG without EC", () => {
    expect(lines(plainAgencyCsv("pagibig", "2027-01-01", [row()]))).toEqual([
      "Pag-IBIG MID,Last name,First name,Middle name,Month,Employee share,Employer share",
      "1234-5678-9012,Dela Cruz,Juan Carlos,Santos,January 2027,200.00,200.00",
    ]);
  });

  it("keeps each name part in its own column and leaves a missing middle name and ID number blank", () => {
    const [, line] = lines(plainAgencyCsv("sss", "2027-01-01", [row({ middle_name: null, sss_no: null, last_name: "Santos, Jr." })]));
    expect(line).toBe(',"Santos, Jr.",Juan Carlos,,January 2027,600.00,1000.00,10.00');
  });

  it("still writes the header for a month with no one", () => {
    expect(lines(plainAgencyCsv("pagibig", "2027-01-01", []))[0]).toBe("Pag-IBIG MID,Last name,First name,Middle name,Month,Employee share,Employer share");
  });
});

describe("eprsCsv", () => {
  it("writes PIN, monthly basic salary, status, effectivity and birth date, with no header", () => {
    expect(eprsCsv("2027-01-01", [row()])).toBe("123456789012,15600.00,A,,03/07/1990");
  });

  it("marks newly hired, separated and no earnings with their date", () => {
    const csv = eprsCsv("2027-01-01", [
      row({ hire_date: "2027-01-11" }),
      row({ hire_date: "2027-01-04", separated_on: "2027-01-20" }),
      row({}, { gross: peso(0), philhealthBase: null }),
    ]);
    expect(lines(csv)).toEqual([
      "123456789012,15600.00,NH,01/11/2027,03/07/1990",
      "123456789012,15600.00,S,01/20/2027,03/07/1990",
      "123456789012,0.00,NE,01/01/2027,03/07/1990",
    ]);
  });

  it("leaves a missing PIN and birth date blank, and uses gross pay when the salary wasn't saved", () => {
    expect(eprsCsv("2027-01-01", [row({ philhealth_no: null, birth_date: null }, { philhealthBase: null })])).toBe(",20000.00,A,,");
  });
});
