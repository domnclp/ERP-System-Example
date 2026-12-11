# Design: PDFs

Part of the [design system](../DESIGN.md).

## PDFs

Always light, whatever the screen theme.

- **The payslip PDF** (payslip-pdf ticket 02; one column, layout A) is A6, 105 × 148 mm, **black ink only**, in the register's two faces: names, lines, bases and amounts in **Noto Serif** (₱ sign, digits all one width), and the company name, PAYSLIP, the DRAFT tag, the section heading rows, the total labels and NET PAY in bold **Noto Sans**: hierarchy comes from size, weight and two greys, which print as black halftone.
  - Red is kept for the DRAFT tag alone.
  - It prints one per page, on A6 or enlarged to fill an A4, Letter (8.5 × 11 in) or Long (8.5 × 13 in) sheet (twice its size on A4, limited by height on Letter), or four per A4, Letter or Long sheet, each shrunk just enough to fit its quarter (about 94% on Letter, full size on A4 and Long), centred, with dashed cut lines on the quarters (sizes and scales in `lib/exports.ts`).
  - Top to bottom:
  - the company name in 10pt bold capitals, the Employer page's business name (its registered name if there's none), with the address, phone, fax and email lines centred under it;
  - a 1pt black rule, then "PAYSLIP" in 8.5pt bold, a small red-outlined "DRAFT · NOT YET APPROVED" tag beside it until approved, and "For the period November 16–30, 2026" on the right;
  - the employee's name in 8pt bold over "AEP-2018-163 · Warehouse Laborer · Warehouse", and on the right "Daily rate ₱610.00" with "₱76.25 an hour" under it;
  - one table in three sections, each label, basis and amount: **Earnings** (full days, half days, annual leave, sick leave, holidays, premium, overtime, night differential and night differential in regular hours when there's some, and unused leave when paid), **Deductions** (cash advance, SSS, PhilHealth, Pag-IBIG, withholding tax, late / undertime, then each government loan by its kind, its basis "₱350.00 not taken" when the month end couldn't take all of it) and **Adjustments / others** (Added or Deducted, with the reason).
    - Each section opens with a darker grey (`#CCCCCC`) heading row and closes with a lighter grey (`#E6E6E6`) total row (Gross pay, Total deductions, Total adjustments / others); with no adjustments / others, its total row reads "No adjustments / others" at ₱0.00.
    - Lines have 0.3pt rules.
    - The basis is the sum that makes the amount, in 6pt: "13 days × ₱610.00", "3 h × ₱76.25 × 125%", and for the government lines how the table gives it: "₱18,261.88 month pay, bracket ₱18,250.00–₱18,749.99" (a fixed share), "2.5% × ₱18,261.88 month pay" (a percent), "₱7,549.39 taxable pay, under ₱10,417.00" or "… : ₱937.50 + 20% over ₱16,667.00" (the BIR step), "Not withheld".
    - On the first cutoff, SSS says "Half of ₱500.00, first cutoff's pay" and PhilHealth "Deducted on the second cutoff's pay"; on the second cutoff PhilHealth reads "On ₱39,000.00 basic salary (₱1,500.00 × 26 days)"; a cutoff still waiting says "Waits for …".
    - A ₱0 line shows a dash; a ₱0 earning or cash advance leaves its basis blank;
  - net pay between two 1.5pt rules: "NET PAY" in 9pt bold and the amount in 16pt bold, with no sum (the totals are just above);
  - at the foot of the slip, three signature blocks: Prepared by and Approved by (the admins picked on the Employer page, with "Payroll Administrator" and "Proprietress" under the line; blank when nobody is picked), and Received by (the employee's name, "Employee's signature" under the line), each with room to sign above its line.
- **The register PDF** is landscape on A4, Letter or Long, in the payslip's black and two greys, with the red DRAFT tag alone.
  - **Two faces**: names, amounts and text in **Noto Serif** 8pt, whose digits are all one width so amounts line up; the company name, title, column headings and footer in bold **Noto Sans**, so the structure stands apart from the content.
  - The payslip uses the same two faces.
  - Page 1 opens with the payslip's company block (the name in 13pt bold capitals, the address, phone, fax and email lines centred under it), a 1pt black rule, then "PAYROLL REGISTER" in 11pt bold with the DRAFT tag beside it on the left, and "For the period …" on the right (no pay day, status or "Amounts in Philippine pesos").
  - The table: roomy rows, about 20 to a page; a dark grey (`#CCCCCC`) one-row heading with a black rule above and below: No., Employee, Daily rate, Days, Overtime, Premium, Gross pay, Cash adv., SSS, PhilHealth, Pag-IBIG, Tax, Late/UT, Loans (government loans), Total, Adj. and Net pay, with no EARNINGS or DEDUCTIONS row over them.
  - It repeats at the top of every page.
  - One row per employee, number first, in register order (last name, then first), with 0.3pt rules and no stripes.
  - Amounts have no ₱ sign, and ₱0 is a dash.
  - Last comes a light grey (`#E6E6E6`) "TOTAL · 12 employees" row.
  - Under it are the Prepared by and Approved by signature lines, named as on the payslip.
  - Every page's foot says the company, the register and when it was generated on the left, and "Page 2 of 5" on the right.
- **The itinerary PDF** (ITIN-10) is the paper sheet, A4 or A6, in black ink and the register's two faces and grey: the company block (name and the fixed address lines) over a 1pt rule, "ITINERARY" in bold Noto Sans, then label and value rows in Noto Serif (Date, TIN, Names, Vehicle, Departure, the last only when set).
  - The table is ruled on all sides, with a `#CCCCCC` heading row (Time, Purpose, Contact, Status) that repeats on every page. Rows are tall enough to write on (34pt on A4, 32pt on A6) and never split across pages. Instructions sit under the purpose as "Note: …" in a slightly smaller size. The Status column is empty.
  - Under the table, pushed to the foot of the last page, are two signature lines: Prepared by with the preparer's name below the line, and a blank Received by. A fixed "Page 1 of 2" sits at the foot of every page.
  - Type, margins and rows scale with the paper; ten stops on A6 always run to a second page.
- **Report PDFs** (PAY-10) are portrait A4 in the register's black, two greys and two faces, under the same company heading, but shaped like the agency's or BIR's own papers, not like a payslip or the register.
  - **Contribution list** (one per agency per month): the title "SSS CONTRIBUTIONS" with "For the month of October 2026", the employer's registered name, its number with that agency, address and TIN; then one row per employee (no., name as last, first, middle, the agency ID, gross pay, employee share, paid by employer, employer share, EC for SSS, total), a missing ID printed as **MISSING** in bold Noto Sans, a totals row, a note on missing IDs, and Prepared by and Approved by.
  - **BIR 2316 worksheets**: a first page listing every employee's gross compensation, taxable and tax withheld with totals, then one page per employee laid out like the form: Part I employee (name, TIN, address, birthday, employee no., minimum wage earner, statutory minimum wage per day and per month), Part II employer (name, TIN, address with ZIP, RDO), Part IV-A summary and Part IV-B details (a minimum wage earner's page adds statutory minimum wage, holiday pay, overtime pay and night shift differential lines at the top; there's no hazard pay line), each a grey heading bar over label and amount lines with subtotals on the lighter grey, and signature lines for the employer and the employee.
  - Lines use the form's names, not its item numbers, which differ between editions; tax due reads "Worked out in December" until the year-end adjustment has run.
  - It's titled a worksheet for BIR Form 2316, to copy onto the official form.
  - **Year-end inventory list** (INV-20): "INVENTORY LIST" with "As of December 31, 2027", the taxpayer (registered name), TIN, address and "Costing: Moving weighted average"; then a table per stockroom (Materials, then Office) with "MATERIALS STOCKROOM" over it: item, unit, quantity, unit cost (to the centavo, "—" when there's none) and total cost, items by name, and a light grey stockroom total row; a GRAND TOTAL row; a note that the unit cost is the average at Dec 31; Prepared by (who saved the list, "Procurement Head") and Approved by (the Employer page's approver, "Proprietress").
  - A leaver's own worksheet (PAY-26) has the same pages for that employee alone, and its title line adds "· Dated September 15, 2026", the final pay day.
