import { describe, expect, it } from "vitest";
import { EXPORT_MENU, PAPER, THIRTEENTH_MENU, fileOf, fourUpScale, oneUpScale, readFile, readThirteenthFile, saveAs, saveThirteenthAs, type MenuStep } from "./exports";

// Every file the menu can lead to, walking its steps.
const files = (steps: MenuStep[]): string[] => steps.flatMap((s) => (s.file ? [s.file] : files(s.next?.choices ?? [])));

describe("the list of downloads", () => {
  it("offers payslips 1 per page on A6, A4, Letter and Long, and 4 per page without A6", () => {
    const payslips = EXPORT_MENU.find((s) => s.label === "Payslips (PDF)")!;
    const [one, four] = payslips.next!.choices;
    expect(one!.label).toBe("1 per page");
    expect(one!.next!.choices.map((c) => c.label)).toEqual(["A6", "A4", "Letter (8.5 × 11)", "Long (8.5 × 13)"]);
    expect(four!.label).toBe("4 per page");
    expect(four!.next!.choices.map((c) => c.label)).toEqual(["A4", "Letter (8.5 × 11)", "Long (8.5 × 13)"]);
  });

  it("offers the register PDF on A4, Letter and Long, and the CSVs in one click", () => {
    const register = EXPORT_MENU.find((s) => s.label === "Register (PDF)")!;
    expect(register.next!.choices.map((c) => c.file)).toEqual(["register-a4.pdf", "register-letter.pdf", "register-long.pdf"]);
    expect(EXPORT_MENU.filter((s) => s.file).map((s) => s.file)).toEqual(["register.csv", "payout.csv"]);
  });

  it("reads every file the menu offers back to itself", () => {
    const all = files(EXPORT_MENU);
    expect(all).toHaveLength(12);
    for (const f of all) expect(fileOf(readFile(f)!)).toBe(f);
  });

  it("refuses old and made-up files", () => {
    for (const f of ["payslips-a6.pdf", "payslips-a4.pdf", "register.pdf", "payslips-4-a6.pdf", "register-a6.pdf", "payslips-2-a4.pdf", "x.csv", ""]) {
      expect(readFile(f)).toBeNull();
    }
  });

  it("names the saved file after the choice and the cutoff", () => {
    expect(saveAs(readFile("payslips-4-letter.pdf")!, "2026-11-01")).toBe("payslips-4-per-page-letter-2026-11-01.pdf");
    expect(saveAs(readFile("payslips-1-a6.pdf")!, "2026-11-01")).toBe("payslips-1-per-page-a6-2026-11-01.pdf");
    expect(saveAs(readFile("register-long.pdf")!, "2026-11-01")).toBe("payroll-register-long-2026-11-01.pdf");
    expect(saveAs(readFile("register.csv")!, "2026-11-01")).toBe("payroll-register-2026-11-01.csv");
    expect(saveAs(readFile("payout.csv")!, "2026-11-01")).toBe("payout-2026-11-01.csv");
  });
});

describe("the 13th-month downloads", () => {
  it("offers the cutoff menu's payslips and register, without the payout list", () => {
    expect(files(THIRTEENTH_MENU)).toEqual(files(EXPORT_MENU).filter((f) => f !== "payout.csv"));
    expect(files(THIRTEENTH_MENU)).toHaveLength(11);
  });

  it("reads the payslips, the register and its CSV, but no payout list", () => {
    for (const f of ["payslips-1-a6.pdf", "payslips-4-long.pdf", "register-letter.pdf", "register.csv", ...files(THIRTEENTH_MENU)]) {
      expect(fileOf(readThirteenthFile(f)!)).toBe(f);
    }
    for (const f of ["payout.csv", "payslips-4-a6.pdf", "register-a6.pdf", "register.pdf", "x.csv", ""]) expect(readThirteenthFile(f)).toBeNull();
  });

  it("names the saved file after the choice and the year", () => {
    expect(saveThirteenthAs(readThirteenthFile("payslips-1-a6.pdf")!, 2026)).toBe("13th-month-payslips-1-per-page-a6-2026.pdf");
    expect(saveThirteenthAs(readThirteenthFile("payslips-4-letter.pdf")!, 2026)).toBe("13th-month-payslips-4-per-page-letter-2026.pdf");
    expect(saveThirteenthAs(readThirteenthFile("register-long.pdf")!, 2026)).toBe("13th-month-register-long-2026.pdf");
    expect(saveThirteenthAs(readThirteenthFile("register.csv")!, 2026)).toBe("13th-month-register-2026.csv");
  });
});

describe("paper", () => {
  it("knows each sheet's size in points", () => {
    expect(PAPER.letter).toMatchObject({ width: 612, height: 792 });
    expect(PAPER.long).toMatchObject({ width: 612, height: 936 });
  });

  it("shrinks a payslip just enough to fit a quarter sheet", () => {
    expect(fourUpScale("letter")).toBeCloseTo(0.944, 3);
    expect(fourUpScale("a4")).toBe(1);
    expect(fourUpScale("long")).toBe(1);
  });

  it("enlarges one payslip as far as the sheet allows", () => {
    expect(oneUpScale("a6")).toBe(1);
    expect(oneUpScale("a4")).toBeCloseTo(2, 3);
    // Letter runs out of height before width.
    expect(oneUpScale("letter")).toBeCloseTo(1.888, 3);
    expect(oneUpScale("long")).toBeCloseTo(2.056, 3);
  });
});
