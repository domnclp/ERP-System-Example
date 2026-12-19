# Design: Reports & Exports

Part of the [design system](../DESIGN.md).

## Payroll reports

- Every report counts approved and locked payrolls only, and its sub line says so.
- **13th-month pay** (PAY-8): pay it by December 24. From December 1 a notice says so; from December 25 it turns amber: "The 13th month was due December 24. Pay it now." A leaver paid at final pay shows only what December pays in the totals, with a note of what was paid.

## Year-end reports

`payroll/reports/year-end`: 13th-month pay, BIR 2316, the alphalist (BIR 1604-C) and Annex F as tabs for one year (direction A · Tabs, 2026-12-12). It copies Remittances part for part, in a wider centred column, `max-w-[76rem]` (about 1216px), so the BIR 2316 peek fits beside its table; the other differences are below.

- **Title row:** "Year-end reports", with the sub line "13th-month pay, certificates and BIR's year-end lists for 2026, from approved payslips." Its one action is the year picker: a `Menu` named by the year, listing the years with an approved cutoff, latest first. No Set due dates: year-end due dates are fixed.
- **Tabs:** 13th month, BIR 2316, Alphalist 1604-C, Annex F, with the agency tabs' look and marks. The mark follows the report row's status, so a tab is checked once paid (13th month) or once its final files are downloaded. The address keeps `?year=` and `?report=`.
- **Report header:** the report's full name, with the slate source line under it. At the right, **Export** (a `Menu` with the report's files) and, on the 13th month tab only, **Pay 13th month** (`btnPrimary`), then under them the due badge: "Due Dec 24, 2026", "Give to employees by Jan 31, 2027", "File by Jan 31, 2027" or "Send to BIR by Feb 28, 2027", in the Remittances badge's tones, or the report row's status once late or done.
- **Source line:** 13px `slate`: which payslips the figures come from, and TINs missing in `notice-ink`. The rules behind the figures are on the Help page. The 13th month tab's notice or warning (PAY-8) sits under it.
- **Figures band:** the Remittances band. The first figure is `pay-net` green on 13th month (what's owed or paid) and Annex F (Qualify), else `entered`.
  - 13th month: Owed by December 24 (Paid once paid), Basic pay counted, Dec 16–31 estimate, Shortfall after December's second cutoff, Employees.
  - BIR 2316: Taxable compensation, Pay earned, Tax withheld, Certificates.
  - Alphalist: Tax withheld, Schedule 1, Schedule 2, Gross compensation.
  - Annex F: Qualify, Don't qualify, Tax due, Tax withheld (qualified employees only).
- **Table:** each report's `DataTable`, its columns unchanged, except on BIR 2316.
- **BIR 2316 table and peek** (direction B · Side peek, 2026-12-12), `year-end/certificate-peek.tsx`:
  - The card has no title (the report heading names it): the count, "100 certificates", and the search. Four columns: Employee, TIN, Taxable, Tax withheld, with Taxable and Tax withheld totalled in the floating bar. No details toggle.
  - After the name: "No TIN yet" (amber), "Separated" (grey), and "Previous employer" (navy dot) when a previous employer's taxable pay or tax withheld is over ₱0.
  - A plain click on a name opens the peek beside the table, which narrows to make room; the open row is marked as on the payroll register. The address holds `&employee=<id>` (`history.replaceState`). Escape or ✕ closes it. Under 1280px (beside the peek the table wouldn't fit its card), or with a modifier key, the name opens the year's last approved payslip instead.
  - The peek: 400px, `surface`, hairline border, `rounded-lg`, `shadow-float`, sticky 12px from the top. Head: the name (18px bold), then "TIN 123-456-789-000 · 2026" in `slate` ("No TIN yet" in `notice-ink`), and a ✕. **This employer**: Pay earned, 13th month, SSS, PhilHealth, Pag-IBIG, Adjustments and others, Taxable (semibold), Tax withheld, one line each with a `rule` between, ₱0 as a dash. **Previous employer** (only with figures): Taxable, Tax withheld. No combined year figure: PAY-23 is open and the form's Part III stays blank. Then **Download this 2316** (`btnOutlineNavy`, Payroll Export only) and **Last payslip** (`btnOutline`). Each employee fades in (`animate-peek-fade`).
- **Alphalist Export:** the DAT file with an amber "Check first", the two schedule CSVs, and "1604-C (official form)" once December 16–31 is approved (not marked Unconfirmed), then a slate note to check the DAT file in BIR's Validation Module. Without the company's TIN the note links to the Employer page instead of the DAT file.

## Remittances

`payroll/reports/remittances`: one agency at a time (direction B, 2026-12-12), in the same centred `max-w-[68rem]` column as Reports & Exports.

- **Title row:** `PageHeader` with no sub line. Its actions: **Set due dates** (Super Admin) as a quiet `btnSecondary`, then the month picker (the one on Reports & Exports). The page opens on the latest month with an approved cutoff.
- **Agency tabs:** SSS, PhilHealth, Pag-IBIG, BIR 1601-C, in the inventory category tab style: 44px tall, the picked tab `ink` 600 over a 2px `navy-800` underline, the rest `slate` 500, one `hairline` under the row. Each ends with its status mark: a `slate` dot when due, `leave-ink` due soon, `danger` late, a `pay-net` `CheckCircle` once recorded. No amounts.
- **Agency header:** the agency name in Playfair 800 at 28px. At the right: **Export** (a `Menu`, quiet) and **Record remittance** (`btnPrimary`; "Record filing" on BIR 1601-C), the page's one primary, then under them the due badge (`StatusBadge`): "Due Dec 31, 2026" grey, amber when soon, "Late · was due Dec 10, 2026" red, or "Remitted Dec 8" green with a check. Once recorded, a slate line under the name gives the note, who changed it and when, and the reference number.
- **Export menu:** the agency's PDF and CSV lists, its official form once the month's second cutoff is approved (SSS: "R-3 (official form)", only in March, June, September and December; PhilHealth: "RF-1 (official form)"; Pag-IBIG: "MSRF (official form)", and "STLRF (official form)" only in a month with Pag-IBIG loan payments; not marked Unconfirmed), and its upload file (PAY-22) with an amber "Unconfirmed", then a slate note: no upload has worked yet, and how many employees have no ID number, so it's blank in the file (`notice-ink`). BIR 1601-C has its Figures (CSV) and, once the month's second cutoff is approved, "1601-C (official form)".
- **Figures band:** between two `hairline` rules, equal columns split by `rule` lines, tabular digits, aligned on the bottom edge. **Total to send** at 24px 600 in `entered`, then Employee share, Employer share and, for SSS, EC at 18px 600. BIR 1601-C has its own band (below).
- **Lists** (`RemittanceList`, not `DataTable`: read and checked, never sorted or filtered): a heading with its count in slate, a slate line and the search on the right, then a `card`. Header row on `copy-2`, `ink` 600. Rows 12 × 10px, one line, no column lines, alternate rows on `mist`, hover `copy-2`; names as plain `link` text with no initials disc. A totals row over a 2px `navy-800` rule, 600 in `entered`, follows the search. Under it a pager: "Showing 1–25 of 96", previous, page numbers (the current one `navy-800` filled) and an outlined "Next page". 25 rows a page; the Employees search and page are kept in the address.
- **Employees:** Playfair 26px heading. Columns: Employee, the agency's ID number, Employee share, Employer share, EC (SSS only), Covered by employer (PAY-21), Total (600 `entered`). The ID shows its last four digits; an eye button after the column's label shows every ID in full (REC-3). A sort button after the eye puts employees with a missing ID first, each group in name order, and keeps it in the address (`?missing=first`). A blank ID shows "Missing" in `notice-ink` 500, and an amber dot after the name names the missing IDs. The band's total repeats in the totals row on purpose.
- **Loans:** "SSS loans" or "Pag-IBIG loans" (PAY-4) with a small 600 heading and no search, only when the month has loan payments.
- **BIR 1601-C** (direction C · The form in three parts, 2026-12-12) shows the month's return, Part II items 14 to 36 (PAY-21). There is no separate page.
  - The slate line under the header ends "· Part II, from 2 approved cutoffs marked November".
  - **Figures band:** the form's sum, with a `slate` operator between figures: **Compensation · 14** − **Non-taxable · 21** = **Taxable · 22** → **Tax withheld · 25**. Labels 13px `slate` with the item number; the first three 22px 600, tax withheld 28px 600 in `entered`. It wraps on narrow screens.
  - **Fill-in key:** one `slate` line, a small dashed box, then "A dashed box is for the accountant to fill in. Type each part into eBIRForms or eFPS from top to bottom."
  - **Three tables**, each a `card` with the plain table style (`th`, `td`; Item, Line on the form, Amount) and a Plex 600 caption with the item range in `slate`: **Compensation · Items 14 to 24** full width, then **Tax · Items 25 to 31** and **Penalties · Items 32 to 36** side by side from 1024px, stacked below. The form's group headings are not rows. Total rows are 600, the amount in `entered`.
  - **Fill-in box:** an amount the accountant fills in (items 26, 28, 29, 32 to 34) sits in a dashed `leave-ink` box. It marks a value to type, not a status, so it's not a Status dot.
  - Under the tables, a `slate` note explains item 23.
- **Due dates:** grey "Due Feb 15", amber from 7 days before, red "Late · was due Feb 15" once it passes. Only the Super Admin sets due dates.
- **Set due dates** dialog: one field per rule, each opening a calendar of the month the rule lands in, so the weekday shows. Days 1 to 28 can be picked; 29 to 31 are struck through, as not every month has them. A full-width button under the grid picks the last day (for BIR's December: the same day as other months). Under each field, a slate line gives the month on screen's due date: "November's is due December 31, 2026."
- A remittance is recorded only once the month's second cutoff is approved.
- Missing ID numbers are named on each employee's row and counted in the Export menu.
- The BIR tab records the Monthly withholding return (BIR 1601-C) filing instead of a remittance.

## Reports & Exports

`payroll/reports`: one summary page in a centred column, `max-w-[68rem]` (about 1200px), with a row per report (direction A · Stacked rows, 2026-12-12).

- **Title row:** `PageHeader` with **Export** (a `Menu`, `btnSecondary`) and **Set due dates** (`btnSecondary`, Super Admin) as its actions. When the month has two cutoffs, Export first asks which one.
- **Toolbar:** the Monthly remittances | Year-end reports toggle on the left; the cutoffs' status line and the month picker on the right.
- **Month picker** (`MonthPicker`, also on Government remittances): an outlined button, "Nov 2026" (`formatShortMonth`), opening a 320px floating panel: the year between arrows, a 4 × 3 grid of months, the picked one navy. Months after the latest with an approved cutoff are `faint` and can't be picked. A footer names the month's cutoffs.
- **Report row:** its own white box, `hairline` border (`danger` when late), 16px apart. From 1024px the rows share the window's height, with a little room at the bottom, and centre their content. Line 1: the name (`font-display`, `text-2xl`, 600; a link to the report, underlined on hover) with its due badge (`StatusBadge`, a check once done) under it, and the figure boxes on the right. Line 2: a progress bar (one segment per step: green done, navy next, red next when late, `rule` to do), "3 of 4 steps done", "Next step: …" (red when late), then the action link and Show more.
- **Figure boxes:** fixed width, `rule` border, no fill, so they line up across rows: a small slate label over the figure in `entered`, tabular digits. A row with one figure keeps it in the right slot; Alphalist and Annex F have none.
- **Action link:** the next step's action as a quiet link, never a button: `link` colour, always underlined, with the `ArrowOutward` icon.
- **Show more** opens the numbered steps under a hairline (green check rings, the next ring navy or red, a connecting line), then "View <report> ›".
- The page has no primary button: a late row stands out by its red border, status and next step.
- Status in the Status style: grey due, amber from 7 days before, red when late, green when done. Dates in full: "Due December 31, 2026".
- Screen readers hear "Done:", "Next:", "Late:" or "To do:" before each step.
- Without Payroll Export, downloads are left out.
- The **late line** on Payroll is red when late, amber when only due soon.
