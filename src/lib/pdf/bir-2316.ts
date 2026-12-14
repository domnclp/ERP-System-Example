import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import type { Placement } from "../certificate-form";

// BIR's own 2316 PDF, September 2021 (ENCS), from bir.gov.ph › BIR Forms › Certificates.
const FORM = path.join(process.cwd(), "src/lib/pdf/forms/bir-2316-sep-2021.pdf");
const SIZE = 8;

/** One page of BIR's 2316 per employee, with that employee's placements written on (PAY-21). */
export async function fillCertificateForms(pages: Placement[][], title: string) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  // Embedded once and drawn under every page, so 120 pages share one copy of the form.
  const [form] = await doc.embedPdf(await readFile(FORM), [0]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const known = new Set(font.getCharacterSet());
  // Helvetica covers ñ and most Latin letters; anything else loses its accent or drops out.
  const printable = (s: string) =>
    [...s].map((ch) => (known.has(ch.codePointAt(0)!) ? ch : ch.normalize("NFD")[0]!)).filter((ch) => known.has(ch.codePointAt(0)!)).join("");

  for (const placements of pages) {
    const page = doc.addPage([form!.width, form!.height]);
    page.drawPage(form!);
    for (const p of placements) {
      const text = printable(p.text);
      const full = font.widthOfTextAtSize(text, SIZE);
      const size = p.maxWidth && full > p.maxWidth ? (SIZE * p.maxWidth) / full : SIZE;
      const width = font.widthOfTextAtSize(text, size);
      const x = p.align === "left" ? p.x : p.align === "right" ? p.x - width : p.x - width / 2;
      page.drawText(text, { x, y: p.y, size, font });
    }
  }
  return doc.save();
}
