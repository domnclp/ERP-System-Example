import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import type { Placement } from "../form-placements";

/** The forms' own PDFs in src/lib/pdf/forms, named by form and version. */
export const FORMS = {
  // BIR's 2316, September 2021 (ENCS), from bir.gov.ph › BIR Forms › Certificates.
  bir2316: "bir-2316-sep-2021.pdf",
  // PhilHealth's RF-1, revised February 2014, from philhealth.gov.ph/downloads/employer/rf1.pdf.
  rf1: "philhealth-rf1-feb-2014.pdf",
  // Pag-IBIG's MSRF, HQP-TMF-381 V07 (08/2024), from pagibigfund.gov.ph/documents/TMF381_MembershipSavingsRemittanceForm.pdf.
  msrf: "pagibig-msrf-v07.pdf",
  // Pag-IBIG's STLRF, HQP-TMF-382 V06 (06/2026), from pagibigfund.gov.ph/documents/TMF382_ShortTermLoanRemittanceForm.pdf.
  // Page 1 is the form; pages 2 and 3 are its guide.
  stlrf: "pagibig-stlrf-v06.pdf",
  // SSS's R-3, REV. 08-99, from sss.gov.ph/wp-content/uploads/2022/03/SSSForms_Contribution_Collection_List.pdf.
  // SSS's PDF is encrypted against changes, which pdf-lib can't read; this copy is its form page, decrypted once.
  r3: "sss-r3-rev-08-99.pdf",
  // BIR's 1601-C, January 2018 (ENCS), from bir-cdn.bir.gov.ph/local/pdf/1601C final Jan 2018 with DPA.pdf. Two pages.
  bir1601c: "bir-1601c-jan-2018.pdf",
  // BIR's 1604-C, January 2018 (ENCS), from bir-cdn.bir.gov.ph/local/pdf/1604-C Jan 2018 Final.pdf. One page.
  bir1604c: "bir-1604c-jan-2018.pdf",
} as const;

/**
 * An official form (PAY-21): one page of the form's own PDF per page of
 * placements, with the placements written on. `formPages` are the form's pages
 * under the placements' pages in order, the last one repeating: [0] puts the
 * first page under every page. `size` is the text size, smaller for a form with small boxes.
 */
export async function fillForm(form: (typeof FORMS)[keyof typeof FORMS], pages: Placement[][], title: string, { formPages = [0], size: textSize = 8 } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  // Each form page is embedded once and drawn under every page it backs, so 120 pages share one copy of the form.
  const backgrounds = await doc.embedPdf(await readFile(path.join(process.cwd(), "src/lib/pdf/forms", form)), formPages);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const known = new Set(font.getCharacterSet());
  // Helvetica covers ñ and most Latin letters; anything else loses its accent or drops out.
  const printable = (s: string) =>
    [...s].map((ch) => (known.has(ch.codePointAt(0)!) ? ch : ch.normalize("NFD")[0]!)).filter((ch) => known.has(ch.codePointAt(0)!)).join("");

  for (const [n, placements] of pages.entries()) {
    const background = backgrounds[Math.min(n, backgrounds.length - 1)]!;
    const page = doc.addPage([background.width, background.height]);
    page.drawPage(background);
    for (const p of placements) {
      const text = printable(p.text);
      const full = font.widthOfTextAtSize(text, textSize);
      const size = p.maxWidth && full > p.maxWidth ? (textSize * p.maxWidth) / full : textSize;
      const width = font.widthOfTextAtSize(text, size);
      const x = p.align === "left" ? p.x : p.align === "right" ? p.x - width : p.x - width / 2;
      page.drawText(text, { x, y: p.y, size, font });
    }
  }
  return doc.save();
}
