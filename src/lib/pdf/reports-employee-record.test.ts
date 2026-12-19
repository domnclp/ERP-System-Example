import { renderToBuffer } from "@react-pdf/renderer";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { EmployeeRecordDocument, type EmployeeRecordDoc, type RecordTable } from "./reports";

const payslips = (year: number, cutoffs: number, note?: string): RecordTable => ({
  title: `Payslips and attendance, ${year}`,
  cols: [{ label: "Cutoff", w: 50 }, { label: "Net pay", w: 50, right: true }],
  rows: Array.from({ length: cutoffs }, (_, i) => [`${year} cutoff ${i + 1}`, "6,589.71"]),
  total: [`Total for ${year}`, "158,153.04"],
  note,
});
const base: EmployeeRecordDoc = {
  letterhead: { businessName: "Example ERP", address: "Sample City", phoneNumbers: "(02) 8123 4567", email: null },
  printed: "Dec 19, 2026, 2:45 PM",
  name: "Ana Reyes Cruz",
  no: "2023014",
  details: [{ title: "Employment", facts: [["Employee no.", "2023014"]] }, { title: "Personal details", facts: [["Sex", "Female"]] }, { title: "Government numbers", facts: [["TIN", "—"]] }],
  pair: [{ title: "Daily rates", cols: [{ label: "Effective", w: 60 }, { label: "Daily rate", w: 40, right: true }], rows: [["Mar 6, 2023", "560.00"]] }],
  tables: [],
  noEntries: null,
  hidden: null,
};
const pages = async (over: Partial<EmployeeRecordDoc>) => {
  const pdf = await getDocumentProxy(new Uint8Array(await renderToBuffer(EmployeeRecordDocument({ doc: { ...base, ...over } }))));
  return (await extractText(pdf)).text.map((t) => t.replace(/\s+/g, " "));
};

describe("EmployeeRecordDocument (REC-9)", () => {
  it("fits a nearly empty record on one page, with no header line", async () => {
    const text = await pages({ noEntries: "Cash advances and payslips.", hidden: "Maternity leave and deliveries need the Payroll Approve permission, so they aren't shown." });
    expect(text).toHaveLength(1);
    for (const s of ["EXAMPLE ERP", "Sample City", "(02) 8123 4567", "EMPLOYEE RECORD", "No entries: Cash advances and payslips.", "need the Payroll Approve permission", "(RA 10173).", "Printed Dec 19, 2026, 2:45 PM", "Page 1 of 1"]) expect(text[0]).toContain(s);
    expect(text[0]).not.toContain("Employee record, no.");
    expect(text[0]).not.toContain("null");
  });

  it("repeats the heading row and the header line on every later page", async () => {
    const text = await pages({ tables: [payslips(2024, 24), payslips(2025, 24), payslips(2026, 24, "Amounts are in pesos.")] });
    expect(text.length).toBeGreaterThan(2);
    text.forEach((t, i) => {
      expect(t).toContain(`Page ${i + 1} of ${text.length}`);
      if (/cutoff \d/.test(t)) expect(t).toContain("Cutoff Net pay");
      if (i) expect(t).toContain("Ana Reyes Cruz Employee record, no. 2023014");
    });
  });

  // Each of these renders a PDF per length, so they get longer than the usual 5 seconds.
  it("never leaves a section heading or a year's total alone on a page", { timeout: 30_000 }, async () => {
    for (let n = 16; n <= 28; n++) {
      const text = await pages({ tables: [payslips(2025, n), payslips(2026, 3)] });
      for (const t of text) {
        for (const year of [2025, 2026]) {
          if (t.includes(`Payslips and attendance, ${year}`)) expect(t, `${n} rows`).toContain(`${year} cutoff 1 `);
          if (t.includes(`Total for ${year}`)) expect(t, `${n} rows`).toContain(`${year} cutoff ${year === 2025 ? n : 3} `);
        }
      }
    }
  });

  it("keeps a heading with its first row when that row is several lines tall", { timeout: 30_000 }, async () => {
    const reason = "Overtime was left out because the paper log came in after the cutoff closed. ".repeat(4);
    const adjustments: RecordTable = {
      title: "Adjustments",
      cols: [{ label: "Cutoff", w: 40 }, { label: "Reason", w: 42 }, { label: "Amount", w: 18, right: true }],
      rows: [["First cutoff", reason, "1.00"], ["b", "b", "1.00"], ["c", "c", "1.00"], ["d", "d", "1.00"]],
    };
    for (let n = 10; n <= 26; n++) {
      for (const t of await pages({ tables: [payslips(2025, n), adjustments] })) {
        if (t.includes("Adjustments")) expect(t, `${n} rows`).toContain("First cutoff");
      }
    }
  });

  it("prints every row when the side-by-side tables run past page 1", async () => {
    const leave: RecordTable = { title: "Leave allowances", cols: [{ label: "Year", w: 50 }, { label: "Left", w: 50, right: true }], rows: Array.from({ length: 50 }, (_, i) => [`Leave row ${i + 1}.`, "5"]) };
    const text = await pages({ pair: [...base.pair, leave] });
    expect(text).toHaveLength(2);
    for (const t of text) expect(t).toContain("Year Left");
    expect(text.join(" ").match(/Leave row \d+\./g)).toHaveLength(50);
    expect(text.join(" ").match(/Mar 6, 2023/g)).toHaveLength(1);
  });
});
