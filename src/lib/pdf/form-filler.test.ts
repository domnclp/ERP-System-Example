import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { annualReturnPlacements } from "../annual-return-form";
import { remittanceFigures } from "../contributions";
import { peso } from "../money";
import { r3Placements } from "../r3-form";
import { STLRF_TEXT_SIZE, stlrfPlacements } from "../stlrf-form";
import { withholdingReturn } from "../withholding-return";
import { withholdingReturnPlacements } from "../withholding-return-form";
import { FORMS, fillForm } from "./form-filler";

describe("fillForm", () => {
  it("writes PhilHealth's RF-1 once per page, with the page's text on it", async () => {
    const bytes = await fillForm(
      FORMS.rf1,
      [
        [{ item: "7 last name 1", x: 199.6, y: 353.9, text: "PEÑA", align: "left" }],
        [{ item: "14 grand total PS", x: 674.3, y: 108.7, text: "5,500.00", align: "right" }],
      ],
      "PhilHealth RF-1 November 2026",
    );
    const { totalPages, text } = await extractText(await getDocumentProxy(bytes));
    expect(totalPages).toBe(2);
    expect(text[0]).toContain("EMPLOYER’S REMITTANCE REPORT");
    expect(text[0]).toContain("PEÑA");
    expect(text[1]).toContain("5,500.00");
  });

  it("writes Pag-IBIG's MSRF once per page, in its smaller text", async () => {
    const bytes = await fillForm(
      FORMS.msrf,
      [
        [{ item: "last name 1", x: 222.7, y: 452.2, text: "PEÑA", align: "left" }],
        [{ item: "total remittance", x: 177, y: 489.6, text: "5,200.00", align: "left" }],
      ],
      "Pag-IBIG MSRF November 2026",
      { size: 6.5 },
    );
    const { totalPages, text } = await extractText(await getDocumentProxy(bytes));
    expect(totalPages).toBe(2);
    expect(text[0]).toContain("HQP-TMF-381");
    expect(text[0]).toContain("PEÑA");
    expect(text[1]).toContain("5,200.00");
  });

  it("builds the R-3 from SSS's form page, filled", async () => {
    const sent = remittanceFigures([{ sss: 1750, philhealth: 0, pagibig: 0, employer: { sss: 3500, philhealth: 0, pagibig: 0, ec: 30 } }]);
    const rows = [{ employee: { id: "e1", last_name: "Peña", first_name: "Juan", middle_name: null, name_extension: null, sss_no: "34-1234567-8", separated_on: null }, sent }];
    const pages = r3Placements({
      quarterEnd: "2026-12-01",
      months: [rows, rows, rows].map((r) => ({ rows: r, remitted: null })),
      employer: { sssNo: null, name: "Example ERP", address: null, zipCode: null, phone: null },
      signer: { name: null, title: null },
    });
    const bytes = await fillForm(FORMS.r3, pages, "SSS R-3 quarter ending December 2026");
    const { totalPages, text } = await extractText(await getDocumentProxy(bytes));
    expect(totalPages).toBe(1);
    expect(text[0]).toContain("Contribution Collection List");
    expect(text[0]).not.toContain("INSTRUCTIONS");
    expect(text[0]).toContain("PEÑA");
    expect(text[0]).toContain("NOTHING FOLLOWS");
  });

  it("builds the STLRF from the form's first page only, without its guide", async () => {
    const pages = stlrfPlacements({
      rows: [{ employee: { last_name: "Peña", first_name: "Juan", middle_name: null, name_extension: null, pagibig_no: "1234-5678-9012" }, loans: [{ id: "a", kind: "pagibig_calamity", taken: peso(500), notTaken: peso(0), applicationNo: null }] }],
      employer: { pagibigNo: null, name: "Example ERP", address: null, zipCode: null, phone: null, email: null },
    });
    const bytes = await fillForm(FORMS.stlrf, pages, "Pag-IBIG STLRF November 2026", { size: STLRF_TEXT_SIZE });
    const { totalPages, text } = await extractText(await getDocumentProxy(bytes));
    expect(totalPages).toBe(1);
    expect(text[0]).toContain("HQP-TMF-382");
    expect(text[0]).not.toContain("GUIDE IN ACCOMPLISHING");
    expect(text[0]).toContain("CALAMITY LOAN (CAL)");
    expect(text[0]).toContain("PENA");
  });

  it("builds the 1601-C on the form's two pages, each on its own", async () => {
    const pages = withholdingReturnPlacements({
      month: "2026-11-01",
      items: withholdingReturn("2026-11-01", []).items,
      employer: { tin: "123-456-789", rdoCode: null, name: "Example ERP", address: null, zipCode: null, phone: null, email: null },
      signer: { name: "Maria Santos", title: "Proprietress" },
    });
    const bytes = await fillForm(FORMS.bir1601c, pages, "BIR 1601-C November 2026", { formPages: [0, 1] });
    const { totalPages, text } = await extractText(await getDocumentProxy(bytes));
    expect(totalPages).toBe(2);
    expect(text[0]).toContain("1601-C 01/18ENCS P1");
    expect(text[0]).toContain("MARIA SANTOS, PROPRIETRESS");
    expect(text[1]).toContain("1601-C 01/18ENCS P2");
    expect(text[1]).toContain("Schedule I");
  });

  it("builds the 1604-C on the form's one page", async () => {
    const page = annualReturnPlacements({
      year: 2026,
      withheld: Array.from({ length: 12 }, () => peso(1000)),
      filed: Array.from({ length: 12 }, () => null),
      refundedOn: "2026-12-29",
      employer: { tin: "123-456-789", rdoCode: null, name: "Example ERP", address: null, zipCode: null, phone: null, email: null },
      signer: { name: "Maria Santos", title: "Proprietress" },
    });
    const bytes = await fillForm(FORMS.bir1604c, [page], "BIR 1604-C 2026");
    const { totalPages, text } = await extractText(await getDocumentProxy(bytes));
    expect(totalPages).toBe(1);
    expect(text[0]).toContain("1604-C 01/18 P1");
    expect(text[0]).toContain("12,000.00");
    expect(text[0]).toContain("MARIA SANTOS, PROPRIETRESS");
  });
});
