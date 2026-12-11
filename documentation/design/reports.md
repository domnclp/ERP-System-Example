# Design: Reports & Exports

Part of the [design system](../DESIGN.md).

## Payroll reports

The Reports index and its three reports (payroll-menu ticket 02; the Super Admin picked direction A, the figure box, 2026-10-28):
- **Titles** follow the cutoff page: "13th-month pay for 2026", "Certificate of Compensation (BIR 2316) for 2026"; Remittances is "Government remittances", with the month at the start of its sub line. Every report's sub line keeps saying it counts approved and locked payrolls only.
- **The year switcher** is one outlined 44px group: a previous arrow, the year in ink, a next arrow. On Remittances it keeps the chosen month.
- **The index** is Reports & Exports (below); opened fresh, each report's back link returns to it.
- **13th-month pay** leads with one full-width row of three figures (30px): the year's total in `pay-net` green (it's pay employees receive), Basic pay in `entered` navy, and the employee count.
  - Each figure is a link that sorts the table by it (the two amounts highest first, Employees A to Z).
  - On hover or focus it shows "Sort …", and the chosen figure stays shaded.
  - Beside the year switcher, an **Export** menu (with Payroll Export, and only when the year has approved payslips) uses the cutoff Export menu's steps without the payout list: 13th-month payslips (1 or 4 per page, by paper), the 13th-month register (PDF, by paper) and its CSV.
  - The 13th-month payslip is the cutoff payslip's A6 layout with one section, BASIC PAY BY MONTH, and, in place of NET PAY, a row with the working ("₱395,200.00 ÷ 12") and the 13th-month pay beside it at half the net pay size, then "Nothing is deducted."
  - It has no due date.
  - With Payroll Export, a name in the table opens that employee's own 13th-month payslip (A6 PDF) in a new tab; without it, the employee page. the 13th-month register is the payroll register's landscape page with its own columns.
  - A leaver paid at final pay (PAY-8): in the table the 13th-month pay cell shows what December pays (₱0.00 when paid in full) with a 12px slate note after it, "Paid at final pay: ₱21,000.00", and only what December pays counts in the totals.
  - The register PDF prints "Paid at final pay 21,000.00" in that cell when December pays nothing; the CSV adds a Paid at final pay column; the 13th-month payslip's working reads "₱252,000.00 ÷ 12, less ₱21,000.00 paid at final pay".
  - **The 13th-month payment** (PAY-8, 2026-11-26): once December's first cutoff is approved, the table's columns become Basic pay counted, Dec 16–31 estimate (with a slate "11 days × ₱645.00" note) and Owed by Dec 24; once paid, 13th-month payment; after December's second cutoff, 13th month earned and Shortfall too.
  - The first figure reads Owed by December 24 or Paid.
  - Above the figures, on the left, from December 1 a status notice (mist fill, ink 14px text, 6px corners) says "Pay the 13th month by December 24."; from December 25 it's the notice-amber box with a WarningCircle: "The 13th month was due December 24. Pay it now."
  - On the right, with Payroll Approve while it's owed, the primary **Pay 13th month** button opens a confirmation naming the total and the number of employees.
  - Neither shows once it's paid; the sub line says "Paid Dec 20, 2027."
  - The register PDF and CSV take the same columns, and the 13th-month payslip's working reads "(₱120,000.00 + ₱7,095.00 for Dec 16–31, 11 days × ₱645.00) ÷ 12", with "Earned for the year: …" and the shortfall under it once December's second cutoff is approved.
- **Remittances** (Super Admin, 2026-11-20): under the header, the twelve month tabs in one row on a hairline (two rows of six on phones), slate text with the chosen month in ink over a 2px `navy-800` underline.
  - Then two sections, each under a 24px Playfair heading and a slate 14px line.
  - **Totals by agency** is a band between two hairlines with the three agencies in equal columns (the cutoff band's `bandRow`; stacked under 64rem of its width).
  - Each column has the agency's name, the total sent at 30px in `entered`, a slate 12px line splitting it into employee, employer and (SSS) EC, and quiet **PDF** and **CSV** links with the download icon.
  - A notice-amber line under the band names each missing ID with its count ("Missing ID numbers: SSS no. for 1 employee, PhilHealth no. for 1 employee."), and each such employee's row flag names theirs ("Missing PhilHealth no."; Super Admin, 2026-11-12).
  - **Employee contributions** has agency tabs styled like the month tabs, then the DataTable at full width: ID number, employee share, paid by employer (the part of the employee share the company covers), employer share, EC for SSS, and total, with its search, ID-state filter, count and floating totals.
  - Between the agency tabs and the table, a line on the left and, for Payroll Edit once the month's second cutoff is approved, a button on the right.
  - A recorded remittance reads "Remitted Dec 10 · <reference no>" in the Status style with an outline check icon, then the note in ink and "Changed by <name>, <stamp>" in slate 12px; the button is the outline **Change remittance**.
  - Unrecorded, a slate line says it isn't recorded yet (or to record it once the second cutoff is approved) and the button is the primary **Record remittance**.
  - Either opens a narrow dialog titled with the button's words, the agency and month under it: Date paid (the date picker), Reference number (up to 40 characters, with a slate hint naming the SSS PRN or the receipt number), and an optional Note, then Cancel and Save (2026-11-24).
  - **Government loans** (SSS and Pag-IBIG tabs, only when the month has loan payments; 2026-11-27) follows under the same heading style: a DataTable with employee, ID number, loan kind, taken and not taken, with its search, count and floating totals. The agency's PDF adds the same table under the contributions as "<AGENCY> LOAN PAYMENTS", with a total row and a note to remit what was taken.
- **Certificate of Compensation (BIR 2316)** keeps the table, with **Worksheets (PDF)** and **All figures (CSV)** as outlined buttons on the right (the "no TIN" notice stays on the left). A name opens that employee's last approved payslip of the year. Where columns are hidden for width, a row opens to show that employee's 2316 lines (the table's details, below).

## Reports & Exports

`payroll/reports` (Payroll › Menu › Reports & Exports): Reports and All downloads as one page at full width. `/payroll/downloads` and the older `/payroll/exports` redirect here.
- **One year for the whole page:** the outlined year switcher from Reports sits on the right of the page header, whose slate line says reports use approved and locked payrolls only. The year is in the address (`?year=`), and the chosen month too (`&month=`). A cutoff belongs to the year of its marked month, as in the reports.
- **Two sections**, each under a 24px Playfair heading with a slate 14px line and, on the right, a short slate note (Super Admin, 2026-11-20).
- **Cutoffs** spans the full width: one card holding a table, newest first: Cutoff, Status (the cutoff's Status mark, the lock icon for Locked; amber with "· Draft" when it isn't approved or locked), Employees and Net pay (right-aligned, tabular), then a quiet **Payout list** link and the **Download** menu with the same steps as the Export menu.
  - Approved cutoffs take their figures from their saved payslips; the rest are worked out as they stand.
  - The section's note is the notice-amber warning when the year has a draft cutoff ("2 cutoffs aren't approved yet, so their files are marked DRAFT."), else "N cutoffs, all approved".
  - The table has no scroll box, so the Download menu opens over the page.
  - It fits by the card's own width instead: below 44rem it drops Employees and Net pay, below 36rem Payout list (it's in the menu too), and below 32rem Status, with the Draft dot moving under the period.
  - It shows 5 cutoffs at a time: with more, a row under a hairline reads "1–5 of 21 cutoffs" (or "21 of 21 cutoffs" for a single row) on the left, with quiet **Newer** and **Older** links on the right, greyed at either end.
  - The page is in the address (`&page=`) and stays when the month changes; a new year starts at page 1.
- **Remittances and year-end reports:** from 56rem of the page's own width, Government remittances on the left (3 parts) and a column of 13th-month pay over the Certificate of Compensation on the right (2 parts). Narrower, they stack. Each panel is a card with a 16px semibold name and a 12px slate line.
  - **Equal height:** the remittances panel and the two annual panels share one height from 56rem: the right column splits into two equal rows, the agency rows stretch to fill the left panel, and footers sit at each panel's bottom.
  - **Government remittances:** beside the name, left of **View report ›**, an outline Coins icon with "Due to remit, with the employer's share: ₱68,048.00" (Status style, no link; every agency's employee shares (paid by employer included), employer shares and SSS EC for the chosen month's approved cutoffs, to the centavo), left out while the month has no approved cutoff.
    - It counts only agencies not yet remitted; once all three are, it reads "Remitted, with the employer's share: ₱68,048.00" with an outline check icon (2026-11-24).
    - **View report ›** goes to the Remittances report for the chosen month; the month tabs in one row of twelve (two rows of six under 36rem of the page's width), slate text with the chosen month in ink over a 2px `navy-800` underline, on a hairline (Sept for September).
    - Under them, one row per agency (SSS, PhilHealth, Pag-IBIG) with the month in slate (a remitted agency adds "· Remitted Dec 10" in the Status style with an outline check icon), and quiet **PDF** and **CSV** links on the right (the download icon on PDF), or "Not approved yet" while no approved cutoff is marked for that month.
    - Every report CSV keeps its header row even with no rows, so it always opens.
  - **13th-month pay:** "N of 12 months" (a 24px figure) approved so far with the due date, and a 4px `navy-900` bar; footer under a hairline: **View report ›** and, with Payroll Export once a month is approved, a **Download** menu with the 13th-month page's Export choices.
  - **Certificate of Compensation (BIR 2316):** "N of 24 cutoffs" approved so far, counted in the figures, with the same bar; footer **View report ›** and **PDF** and **CSV** links.
- **Without Payroll Export** the Cutoffs section and the download links are left out, and the header's slate line adds "Downloads need the Payroll Export permission."
- The cutoff page's **Export** menu downloads only that cutoff's files; this page holds every download.
