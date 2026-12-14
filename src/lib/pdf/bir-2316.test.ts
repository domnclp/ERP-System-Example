import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { fillCertificateForms } from "./bir-2316";

describe("fillCertificateForms", () => {
  it("writes one page of BIR's form per employee, with their text on it", async () => {
    const bytes = await fillCertificateForms(
      [
        [{ item: "4", x: 45, y: 777, text: "Peña, José", align: "left" }],
        [{ item: "21", x: 306, y: 374, text: "385,000.00", align: "right" }],
      ],
      "BIR 2316 2026",
    );
    const { totalPages, text } = await extractText(await getDocumentProxy(bytes));
    expect(totalPages).toBe(2);
    expect(text[0]).toContain("Certificate of Compensation");
    expect(text[0]).toContain("Peña, José");
    expect(text[1]).toContain("385,000.00");
  });
});
