import { renderToBuffer } from "@react-pdf/renderer";
import Decimal from "decimal.js";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { AnnexFDocument } from "./reports";

const d = (v: string) => new Decimal(v);
const header = { company: "Example ERP", registeredName: null, tin: "123-456-789-000", address: null, zipCode: null, rdoCode: "046", generated: "Jan 20, 2027", preparedBy: null, approvedBy: "Maria Santos" };

describe("AnnexFDocument (PAY-21)", () => {
  it("lists each qualified employee and the totals, then the oath and the notary's lines", async () => {
    const doc = AnnexFDocument({
      year: 2026,
      header,
      lines: [
        { name: "Cruz, Ana", tin: "111-222-333-000", compensation: d("326500.50"), taxDue: d("12500.00"), withheld: d("12500.00") },
        { name: "Reyes, Ben Lim", tin: null, compensation: d("97500.00"), taxDue: d("3200.40"), withheld: d("3200.40") },
      ],
      totals: { compensation: d("424000.50"), taxDue: d("15700.40"), withheld: d("15700.40") },
    });
    const pdf = await getDocumentProxy(new Uint8Array(await renderToBuffer(doc)));
    const t = (await extractText(pdf, { mergePages: true })).text.replace(/\s+/g, " ");
    expect(t).toContain("For the year 2026");
    expect(t).toMatch(/1 Cruz, Ana 111-222-333-000 326,500\.50 12,500\.00 12,500\.00/);
    expect(t).toMatch(/2 Reyes, Ben Lim MISSING 97,500\.00 3,200\.40 3,200\.40/);
    expect(t).toMatch(/TOTAL · 2 employees 424,000\.50 15,700\.40 15,700\.40/);
    expect(t).toContain("1 employee has no TIN on record");
    expect(t).toContain("Maria Santos");
    expect(t).toContain("Notary Public");
  });
});
