import Decimal from "decimal.js";
import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { alphalistColumns, alphalistCsv, alphalistDat, alphalistFileName, employerKeys, type AlphalistEmployee } from "./alphalist";
import { peso } from "./money";

const d = (v: string) => peso(v);
const none = { minimumWage: d("0"), holiday: d("0"), overtime: d("0"), nightDifferential: d("0") };

// Hand-checked: ₱325,000 gross compensation, ₱40,000 of it non-taxable (13th month
// ₱25,000 and contributions ₱15,000), ₱285,000 taxable. ₱5,500 withheld to
// November, ₱250 refunded by December's adjustment: ₱5,250, the tax due.
const juan: AlphalistEmployee = {
  lastName: "Dela Cruz",
  firstName: "Juan",
  middleName: "Santos",
  tin: "123-456-789",
  from: "2026-03-16",
  to: "2026-12-31",
  employmentType: "regular",
  separationReason: null,
  gross: d("300000"),
  adjustments: d("0"),
  thirteenth: d("25000"),
  otherBenefits: d("0"),
  nonTaxableThirteenth: d("25000"),
  nonTaxableLeave: d("0"),
  exempt: none,
  contributions: d("15000"),
  taxable: d("285000"),
  withheld: d("5250"),
  previousTaxable: d("0"),
  previousWithheld: d("0"),
  taxDue: d("5250"),
  minimumWageEarner: false,
  statutoryMinimumWage: null,
  yearEndAdjustment: d("-250"),
  substitutedFiling: true,
};

// Hand-checked: a minimum wage earner who resigned in August. ₱129,000 gross
// compensation, all non-taxable: ₱100,000 minimum wage, ₱5,000 holiday, ₱3,000
// overtime, ₱1,000 night differential, ₱9,000 13th month, ₱1,390 unused leave,
// ₱6,000 contributions, and ₱3,610 other. ₱50,000 taxable from a previous employer.
const maria: AlphalistEmployee = {
  lastName: "Reyes",
  firstName: "María",
  middleName: null,
  tin: "234-567-890-001",
  from: "2026-01-01",
  to: "2026-08-31",
  employmentType: "contractual",
  separationReason: "resigned",
  gross: d("120000"),
  adjustments: d("0"),
  thirteenth: d("9000"),
  otherBenefits: d("0"),
  nonTaxableThirteenth: d("9000"),
  nonTaxableLeave: d("1390"),
  exempt: { minimumWage: d("100000"), holiday: d("5000"), overtime: d("3000"), nightDifferential: d("1000") },
  contributions: d("6000"),
  taxable: d("0"),
  withheld: d("0"),
  previousTaxable: d("50000"),
  previousWithheld: d("1000"),
  taxDue: d("0"),
  minimumWageEarner: true,
  statutoryMinimumWage: { perDay: d("695"), perMonth: d("18127.92") },
  yearEndAdjustment: null,
  substitutedFiling: false,
};

const K = { tin: "987654321", branch: "0000" };
const D1 =
  'D1,1604C,987654321,0000,12/31/2026,1,123456789,0000,"DELA CRUZ","JUAN","SANTOS","",' +
  "0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00," +
  "03/16/2026,12/31/2026," +
  "325000.00,0.00,25000.00,0.00,15000.00,0.00,40000.00,285000.00,0.00,0.00,285000.00," +
  "285000.00,285000.00,5250.00,0.00,5500.00,0.00,250.00,5250.00," +
  '"FILIPINO","R","NA","Y",0.00';
const D2 =
  'D2,1604C,987654321,0000,12/31/2026,1,234567890,0001,"REYES","MARÍA","","",' +
  "50000.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,50000.00,50000.00," +
  "01/01/2026,08/31/2026," +
  "129000.00,695.00,18127.92,217535.00,313," +
  "5000.00,3000.00,1000.00,0.00,9000.00,1390.00,6000.00,3610.00,129000.00,0.00,0.00,0.00," +
  "50000.00,50000.00,0.00,1000.00,0.00,0.00,0.00,0.00," +
  '"FILIPINO","CP","T","N",0.00,100000.00';

describe("alphalistDat", () => {
  const lines = alphalistDat(2026, K, [juan, maria]).split("\r\n");

  it("writes the header, then D1 and C1, then D2 and C2, each line ending in CRLF", () => {
    expect(lines).toHaveLength(6);
    expect(lines[0]).toBe("H1604C,987654321,0000,12/31/2026");
    expect(lines[5]).toBe("");
  });

  it("writes a Schedule 1 record character for character", () => {
    expect(lines[1]).toBe(D1);
    expect(lines[1].split(",")).toHaveLength(49);
  });

  it("puts a minimum wage earner in Schedule 2, character for character", () => {
    expect(lines[3]).toBe(D2);
    expect(lines[3].split(",")).toHaveLength(59);
  });

  it("totals each schedule's amounts in its control record", () => {
    expect(lines[2]).toBe(
      "C1,1604C,987654321,0000,12/31/2026," +
        "0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00," +
        "325000.00,0.00,25000.00,0.00,15000.00,0.00,40000.00,285000.00,0.00,0.00,285000.00," +
        "285000.00,285000.00,5250.00,0.00,5500.00,0.00,250.00,5250.00,0.00",
    );
    // C2 leaves out FACTOR_USED: 5 keys and 40 totals.
    expect(lines[4].split(",")).toHaveLength(45);
    const twice = alphalistDat(2026, K, [maria, { ...maria, lastName: "Santos" }]).split("\r\n");
    expect(twice[2].split(",")[5]).toBe("2"); // the sequence number
    expect(twice[3].split(",").slice(5, 9)).toEqual(["100000.00", "0.00", "0.00", "0.00"]);
    expect(twice[3].split(",").at(-1)).toBe("200000.00");
  });

  it("leaves out a schedule with nobody in it", () => {
    expect(alphalistDat(2026, K, [juan]).split("\r\n").map((l) => l.slice(0, 2))).toEqual(["H1", "D1", "C1", ""]);
  });
});

describe("employerKeys and alphalistFileName", () => {
  it("needs the TIN with its branch code, padded to 4 digits", () => {
    expect(employerKeys("987-654-321-000")).toEqual({ tin: "987654321", branch: "0000" });
    expect(employerKeys("987-654-321-002")).toEqual({ tin: "987654321", branch: "0002" });
    expect(employerKeys("987-654-321")).toBeNull();
    expect(employerKeys(null)).toBeNull();
  });

  it("is TIN + branch + MMDDYYYY + 1604C.DAT", () => {
    expect(alphalistFileName(K, 2026)).toBe("987654321000012312026" + "1604C.DAT");
  });
});

describe("alphalistCsv", () => {
  it("has the DAT's columns, the same rows and a totals row", () => {
    for (const [schedule, line] of [[1, D1], [2, D2]] as const) {
      const csv = Papa.parse<string[]>(alphalistCsv(2026, K, [juan, maria], schedule)).data;
      const datRow = Papa.parse<string[]>(line).data[0];
      expect(csv[0]).toEqual(alphalistColumns(schedule));
      expect(csv[0]).toHaveLength(datRow.length);
      expect(csv[1]).toEqual(datRow);
      expect(csv[2][0]).toBe(`C${schedule}`);
    }
  });

  it("still downloads without the company TIN", () => {
    const row = Papa.parse<string[]>(alphalistCsv(2026, null, [juan], 1)).data[1];
    expect(row.slice(2, 4)).toEqual(["", ""]);
    expect(new Decimal(row.at(-6)!).toFixed(2)).toBe("5250.00"); // ACTUAL_AMT_WTHLD
  });
});
