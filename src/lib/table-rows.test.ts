import { describe, expect, it } from "vitest";
import annexE from "./fixtures/bir-annex-e.json";
import { contributionRowsFrom, csvTemplate, firstUse, rowsFromCsv, SCANNED_PDF, typedContributionRows, withholdingRowsFrom, withholdingRowsFromPdf } from "./table-rows";

const row = (from: string, to: string, employee = "250", employer = "500", ec = "10") => ({
  from, to, employeeKind: "fixed", employee, employerKind: "fixed", employer, ec,
});

describe("contributionRowsFrom", () => {
  it("reads good rows into the stored shape", () => {
    const r = contributionRowsFrom([
      row("0", "5249.99"),
      { ...row("5,250", ""), employeeKind: "percent", employee: "2.5" },
    ]);
    expect(r).toEqual({
      rows: [
        { from: 0, to: 5249.99, employee: { kind: "fixed", value: 250 }, employer: { kind: "fixed", value: 500 }, ec: 10 },
        { from: 5250, to: null, employee: { kind: "percent", value: 2.5 }, employer: { kind: "fixed", value: 500 }, ec: 10 },
      ],
    });
  });

  it("names the row of a gap or an overlap", () => {
    const r = contributionRowsFrom([row("0", "11249.99"), row("11750", "12249.99"), row("12000", "")]);
    expect(r).toEqual({
      errors: [
        "Row 2 starts at ₱11,750.00, but row 1 ended at ₱11,249.99.",
        "Row 3 starts at ₱12,000.00, but row 2 ended at ₱12,249.99.",
      ],
    });
  });

  it("wants the first row from ₱0 and only the last row open-ended", () => {
    expect(contributionRowsFrom([row("100", ""), row("", "")])).toMatchObject({
      errors: ["Row 1 starts at ₱100.00. Start it at ₱0.00, so every pay amount has a bracket.", "Row 1 has no Pay to. Only the last row is open-ended.", "Row 2: enter Pay from as a number, like 5249.99."],
    });
    expect(contributionRowsFrom([row("0", "5000")])).toEqual({
      errors: ["Leave Pay to empty on the last row, so pay above ₱5,000.00 still has a bracket."],
    });
  });

  it("refuses negative amounts and percents over 100", () => {
    expect(contributionRowsFrom([row("0", "", "-1")])).toEqual({ errors: ["Row 1: the employee share can't be negative."] });
    expect(contributionRowsFrom([{ ...row("0", ""), employerKind: "percent", employer: "150" }])).toEqual({
      errors: ["Row 1: the employer share can't be over 100%."],
    });
  });

  it("round-trips the stored rows through the grid", () => {
    const stored = { rows: [{ from: 0, to: null, employee: { kind: "percent" as const, value: 2.5 }, employer: { kind: "percent" as const, value: 2.5 }, ec: 0 }] };
    expect(contributionRowsFrom(typedContributionRows(stored.rows))).toEqual(stored);
  });
});

describe("withholdingRowsFrom", () => {
  it("reads the BIR rows and wants each to start above the one before", () => {
    expect(withholdingRowsFrom([{ from: "0", fixed: "0", percent: "0" }, { from: "10417", fixed: "0", percent: "15" }])).toEqual({
      rows: [{ from: 0, fixed: 0, percent: 0 }, { from: 10417, fixed: 0, percent: 15 }],
    });
    expect(withholdingRowsFrom([{ from: "0", fixed: "0", percent: "0" }, { from: "0", fixed: "0", percent: "15" }])).toEqual({
      errors: ["Row 2 starts at ₱0.00, which isn't above row 1's ₱0.00."],
    });
  });
});

describe("firstUse", () => {
  it("finds the first approved cutoff a version was in force for", () => {
    const old = { effectiveDate: "2023-01-01" };
    const next = { effectiveDate: "2027-01-01" };
    const on = (d: string) => (d >= next.effectiveDate ? next : old);
    const cut = (end: string) => ({ on: end, end });
    expect(firstUse(old, [cut("2026-11-30"), cut("2026-10-31"), cut("2027-01-31")], on)).toBe("2026-10-31");
    expect(firstUse(next, [cut("2026-10-31")], on)).toBeNull();
    // Looked up on another date than its end: a January cutoff ending in February.
    expect(firstUse(next, [{ on: "2027-01-01", end: "2027-02-03" }], on)).toBe("2027-02-03");
  });
});

describe("rowsFromCsv", () => {
  const sss = (lines: string[]) => rowsFromCsv([csvTemplate("contribution").trim(), ...lines].join("\r\n"), "contribution");

  it("reads a good contribution file, with peso signs, commas and percents", () => {
    expect(sss(["0,5249.99,250,510,10", '"₱5,250.00",,5%,10%,30'])).toEqual({
      rows: [
        { from: 0, to: 5249.99, employee: { kind: "fixed", value: 250 }, employer: { kind: "fixed", value: 510 }, ec: 10 },
        { from: 5250, to: null, employee: { kind: "percent", value: 5 }, employer: { kind: "percent", value: 10 }, ec: 30 },
      ],
    });
  });

  it("reads a good withholding file, in any column order", () => {
    const text = "Percent over,Fixed tax,Taxable pay from\n0,0,0\n15%,0,10417\n\n";
    expect(rowsFromCsv(text, "withholding")).toEqual({
      rows: [{ from: 0, fixed: 0, percent: 0 }, { from: 10417, fixed: 0, percent: 15 }],
    });
  });

  it("names the row of a gap, an overlap, an out-of-order row and a negative amount", () => {
    expect(sss(["0,999.99,10,20,0", "1100,1999.99,10,20,0", "1900,2999.99,10,20,0", "3000,,-5,20,0"])).toEqual({
      errors: [
        "Row 2 starts at ₱1,100.00, but row 1 ended at ₱999.99.",
        "Row 3 starts at ₱1,900.00, but row 2 ended at ₱1,999.99.",
        "Row 4: the employee share can't be negative.",
      ],
    });
    expect(rowsFromCsv("Taxable pay from,Fixed tax,Percent over\n0,0,0\n500,0,15\n200,10,20", "withholding")).toEqual({
      errors: ["Row 3 starts at ₱200.00, which isn't above row 2's ₱500.00."],
    });
  });

  it("asks for the template's columns", () => {
    expect(rowsFromCsv("from,to\n0,", "contribution")).toEqual({
      errors: ["The file needs these columns: Pay from, Pay to, Employee share, Employer share, EC. Download the template and fill it in."],
    });
  });
});

describe("withholdingRowsFromPdf", () => {
  // The text unpdf takes from the BIR's Annex E to RR 11-2018 (2023 table).
  it("reads the semi-monthly table from the BIR circular", () => {
    expect(withholdingRowsFromPdf(annexE)).toEqual({
      rows: [
        { from: 0, fixed: 0, percent: 0 },
        { from: 10417, fixed: 0, percent: 15 },
        { from: 16667, fixed: 937.5, percent: 20 },
        { from: 33333, fixed: 4270.7, percent: 25 },
        { from: 83333, fixed: 16770.7, percent: 30 },
        { from: 333333, fixed: 91770.7, percent: 35 },
      ],
    });
  });

  it("refuses a scan, and text without the table", () => {
    expect(withholdingRowsFromPdf(["", " ", ""])).toEqual({ errors: [SCANNED_PDF] });
    expect(withholdingRowsFromPdf(["SSS Circular 2024-006"])).toEqual({
      errors: ["The rows in this PDF couldn't be read. Upload the table as CSV instead."],
    });
  });
});
