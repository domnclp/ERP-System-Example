# Design: PDFs

Part of the [design system](../DESIGN.md). The code is in `src/lib/pdf/`.

## PDFs

- Always light, whatever the screen theme.
- **Black ink only**, with two greys for heading and total rows, which print as black halftone. Red is kept for the DRAFT tag alone.
- **Two faces:** content (names, lines, amounts) in **Noto Serif**, whose digits are all one width; structure (company name, titles, headings, total labels) in bold **Noto Sans**.
- Every PDF opens with the company block from the Employer page.
- Amounts in tables have no ₱ sign, and ₱0 is a dash. A missing government ID prints as **MISSING**.
- Signature lines (Prepared by, Approved by) use the admins picked on the Employer page; blank when nobody is picked.
- Report PDFs (PAY-10) follow the agency's or BIR's own papers, not the payslip.
- **BIR's own forms** (2316, PAY-21) are written onto BIR's PDF with pdf-lib: black Helvetica, no peso sign, one digit per cell for TIN, dates and ZIP codes.
- A draft carries the red "DRAFT · NOT YET APPROVED" tag until approved.
- Paper sizes and scales live in `lib/exports.ts`.
