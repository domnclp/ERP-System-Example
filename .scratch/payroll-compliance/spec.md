# Spec: Government reports, due dates and the new Reports & Exports page

Status: ready-for-agent

From the grill of [03-government-reports-and-deadlines.md](03-government-reports-and-deadlines.md) (its Decisions section, 2026-12-11) and the prototype decision in `reports-prototype.md` (removed; in git at `1605e27`) (layout F1). File layouts and due dates found so far are in `formats.md` (removed; in git at `1605e27`). Requirements touched: PAY-3, PAY-10, PAY-21, PAY-22, PAY-26.

## Problem Statement

From the first real payroll in 2027 on, the company has to send BIR and three agencies their monthly and yearly papers on time. Payroll › Reports & Exports has the remittance lists and the Certificate of Compensation (BIR 2316) worksheets, but the page is hard to find things on. It also leaves out most of what the external accountant and the Super Admin have to prepare:

- Nothing adds up a month's withholding tax for the Monthly withholding return (BIR 1601-C), so the accountant works it out by hand for about 120 employees.
- The 2316 worksheets have to be copied onto BIR's form by hand, one employee at a time.
- There is no alphalist, no list for substituted filing (Annex F), and no agency upload file.
- Nothing says when a remittance or a filing is due, or warns when one is late. Late SSS payments cost 2% a month.
- The accountant is outside the company and hard to reach, so the system has to make the work obvious to whoever opens the page.

## Solution

Rebuild Payroll › Reports & Exports as a quiet summary page. Each report gets its own page with the full figures, the files and Record.

- **Summary page:** a Due dates button above the title, a Year › Month › Cutoff picker in place of the Cutoffs table, and a Monthly remittances | Year end toggle. Under the toggle are four cards across:
  - Monthly: SSS, PhilHealth, Pag-IBIG and BIR 1601-C.
  - Year end: 13th-month pay, BIR 2316, Alphalist (1604-C) and Annex F.
- **Each card** has a heading (name, amount, status), a checklist of linked steps, a short summary paragraph and View ›. A step is ticked only when the system sees the work done.
- **Due dates:** each agency and BIR has an editable rule, and a single month's date can be moved. A late remittance or filing shows as a warning on Reports & Exports, the Dashboard and the Payroll home page.
- **1601-C:** a month's figures in the form's item order, with a CSV, for typing into eBIRForms or eFPS. The filing is recorded like a remittance, on a fourth BIR tab.
- **2316:** filled onto BIR's own PDF form. There's one file for the year, plus each employee's own.
- **Alphalist:** a DAT file in BIR's layout for its Validation Module, with a CSV as the fallback.
- **Annex F:** a PDF ready for the notary, of employees the system finds qualified for substituted filing.
- **Agency files:** one per agency. PhilHealth's follows the published EPRS template. SSS and Pag-IBIG get a plain CSV. Each says "Unconfirmed" until a real upload works.

## User Stories

**Finding the work**

1. As a Payroll user, I want Reports & Exports to show me what's due and what's done for the month at a glance, so that I don't have to open every report to know where things stand.
2. As a Payroll user, I want the page to open on the latest month with an approved cutoff, so that I land where the work is.
3. As a Payroll user, I want to pick a cutoff as Year, then Month, then Cutoff, so that I find a cutoff's files without scrolling a long table.
4. As a Payroll user, I want the picked cutoff's status, headcount and net pay under the picker, so that I know which cutoff I'm looking at.
5. As a Payroll user with Payroll Export, I want one Download beside the picker for the cutoff's files, so that the files I hand out are one click away.
6. As a Payroll user, I want to switch between Monthly remittances and Year end, so that monthly and yearly work don't crowd one screen.
7. As a Payroll user, I want all four monthly cards (SSS, PhilHealth, Pag-IBIG, BIR 1601-C) side by side, so that I see every agency without scrolling.
8. As a Payroll user, I want all four year-end cards (13th-month pay, BIR 2316, Alphalist, Annex F) side by side, so that I see the year's papers together.
9. As a Payroll user, I want each card's heading to give the name, the amount and the status (Due, Late · was due, Remitted, Filed, Not approved yet), so that I know its state in one line.
10. As a Payroll user, I want each card's checklist to tick a step only when the system sees it done, so that a tick always means the work happened.
11. As a Payroll user, I want each checklist step to link to the page where I do it, so that I go straight to the task.
12. As a Payroll user, I want clicking a step never to tick it, so that nobody ticks work that wasn't done.
13. As a Payroll user, I want a late step shown in red and a late card with a red border, so that late work stands out.
14. As a Payroll user, I want a short plain summary on each card (who it covers, the shares, loans included, who is missing a number, when it was paid or filed), so that I can read the state without opening the report.
15. As a Payroll user, I want View › on each card to open the report's own page with the full figures, files and Record, so that the summary stays short.
16. As a Payroll user without Payroll Export, I want the page to hide Download and the download steps, so that I'm not shown buttons I can't use.

**Due dates and warnings**

17. As the Super Admin, I want one due-date rule for each agency and BIR ("day N of the next month" or "the last day of the next month"), so that I set the schedule once and it holds every year.
18. As the Super Admin, I want to move a single month's due date for one agency, so that a holiday or a changed agency schedule doesn't need a new rule.
19. As the Super Admin, I want the rules to start as SSS: last day of the next month, PhilHealth: day 15, Pag-IBIG: day 15, BIR: day 10 with December on January 15, so that the system works before anyone edits them.
20. As the Super Admin, I want the Due dates button on Reports & Exports to open the schedule, so that I find it where the deadlines show.
21. As a Payroll user, I want a remittance or filing to read "Due <date>" until the date passes, so that I know how long I have.
22. As a Payroll user, I want it to turn into a warning when the due date passes with nothing recorded, so that I don't miss a deadline.
23. As a Payroll user, I want a line on the Dashboard from 7 days before a due date with nothing recorded, turning into a warning once it passes, so that I see it without opening Reports.
24. As a Payroll user, I want the same line at the top of the Payroll home page, so that I see it where I do payroll.
25. As a Payroll user, I want the warning to go away once the remittance or filing is recorded, so that finished work stops nagging.
26. As a Payroll user, I want a month with no approved cutoff to show nothing due, so that I'm not warned about pay that doesn't exist yet.

**Monthly withholding return (BIR 1601-C)**

27. As the accountant, I want a month's figures listed in the form's own item order, items 14 to 36, so that I can type them into eBIRForms or eFPS from top to bottom.
28. As the accountant, I want total compensation, each non-taxable part (minimum wage earners' pay, their holiday, overtime and night differential pay, 13th month and other benefits up to ₱90,000, de minimis, contributions, other), taxable compensation and tax withheld, so that every line of the form is filled.
29. As the accountant, I want a cutoff counted in its marked month (PAY-3), so that the 12 months add up to the year's 2316s.
30. As the accountant, I want the figures as a CSV, so that I can keep them with my files.
31. As a Payroll Edit user, I want to record a 1601-C filing (date filed, BIR reference number, an optional note) on a BIR tab beside the three agencies, so that BIR's deadline is tracked like the others.
32. As a Payroll Edit user, I want a recorded filing to be changeable but never removable, so that the record stays.
33. As a Payroll View user, I want to see "Filed <date> · <reference no>" and who last changed it, so that I know it's done.
34. As a Payroll user, I want the 1601-C card summary to give the month's tax withheld and how many employees it covers, so that I can check it against the payroll.

**Certificate of Compensation (BIR 2316)**

35. As the Super Admin, I want each employee's 2316 filled onto BIR's own official form, so that what we hand out is the real form.
36. As the Super Admin, I want one PDF of every employee's 2316 for the year, so that I print them all at once by January 31.
37. As the Super Admin, I want an employee's own 2316 from their employee page, so that I can reprint one.
38. As the Super Admin, I want a leaver's 2316 filled for their final pay day (PAY-26), so that they get it on their last pay day.
39. As the Super Admin, I want the signature lines left blank, so that the employer and the employee sign by hand.
40. As the Super Admin, I want the employer's authorized signer printed by name from a setting, so that I don't write it 120 times.
41. As the Super Admin, I want the 2316's figures to be the same ones the worksheets show today, so that the form and the worksheet never disagree.
42. As the Super Admin, I want the minimum wage earner boxes filled as decided (B3), so that the form follows the choices on Help › Payroll › Questions for the accountant.

**Alphalist and Annex F**

43. As the accountant, I want the year's alphalist as a DAT file in BIR's layout, so that I load it into BIR's Validation Module instead of typing 120 records.
44. As the accountant, I want two schedules, one for employees with tax and one for minimum wage earners, so that the file matches the 1604-C's schedules.
45. As the accountant, I want the file named the way BIR's module expects (TIN, branch code, date, 1604C.DAT), so that the module accepts it.
46. As the accountant, I want the same alphalist as a CSV, so that I can type it in if the module rejects the DAT file.
47. As the Super Admin, I want the system to work out who qualifies for substituted filing, so that nobody has to tick it for each employee.
48. As the Super Admin, I want an employee to qualify only when the company was their only employer that year (no previous-employer figures), their pay came only from the company, and the year-end tax adjustment left tax due equal to tax withheld, so that the list follows RR 11-2018.
49. As the Super Admin, I want Annex F as a PDF with name, TIN, compensation, tax due, and tax withheld and remitted, with blank lines for the signature and the notary, so that I take it to the notary as it is.
50. As the Super Admin, I want the Annex F card to say how many employees qualify and who doesn't and why, so that I can check before printing.
51. As a Payroll user, I want an employee missing a TIN called out on the 2316, Alphalist and Annex F cards, so that I fix it before the files go out.

**Agency files**

52. As the person paying PhilHealth, I want the month's EPRS upload CSV in PhilHealth's published layout, so that I upload it instead of typing.
53. As the person paying SSS, I want a plain CSV of the month's SSS figures, so that I can check My.SSS's pre-filled contribution list against it.
54. As the person paying Pag-IBIG, I want a plain CSV of the month's Pag-IBIG figures, so that I have them in one file until we get the eSRS template.
55. As a Payroll user, I want the plain CSV to hold the agency ID number, last, first and middle name, the month, the employee share, the employer share, and EC for SSS, so that every figure the agency asks for is there.
56. As a Payroll user, I want each agency file to say "Unconfirmed", so that nobody assumes a layout is right before a real upload has worked.
57. As a Payroll user, I want an employee missing an agency ID number flagged on that agency's card, so that the upload doesn't fail on them.

**Download tracking**

58. As a Payroll user, I want the system to note when a report's file was downloaded and by whom, so that the "Download" step can tick itself.
59. As a Payroll user, I want the card to say who downloaded the file and when, so that two people don't both prepare the same remittance.

## Implementation Decisions

**Page structure**

- Reports & Exports becomes the summary page in layout F1, as described in `reports-prototype.md` (removed; in git at `1605e27`). Each report keeps or gets its own page under Reports: SSS, PhilHealth and Pag-IBIG remittances, 1601-C, 13th-month pay, 2316, Alphalist and Annex F. The full figures, files and Record live there.
- The Cutoffs table on Reports & Exports is replaced by the Year › Month › Cutoff picker. The cutoff's existing files (payslips, register, payout list) come from its Download.
- The page opens on the latest month with an approved cutoff. Year end opens on the year of that month.
- The prototype code on branch `claude/sad-clarke-a580c4` is thrown away. Only its decision file carries over.

**Card steps**

- Each card is built from one pure function. It takes what the system knows about that report and period: its figures, missing IDs, recorded remittance or filing, downloads, the due date and today. It returns the heading, the status, the steps (each with its link, ticked or not, late or not) and the summary sentences. The page only draws what it returns.
- Steps per monthly card:
  - SSS, PhilHealth, Pag-IBIG: the month's second cutoff approved, missing ID numbers added, file downloaded, remittance recorded.
  - 1601-C: the month's second cutoff approved, figures downloaded, filing recorded.
- Steps per year-end card:
  - 13th-month pay: as today.
  - 2316: December's second cutoff approved, missing TINs added, PDF downloaded.
  - Alphalist: DAT downloaded.
  - Annex F: PDF downloaded.
- Without Payroll Export, a card drops its download step and Download is hidden. The other steps still show.

**Due dates**

- A new table holds one due-date rule per agency (SSS, PhilHealth, Pag-IBIG, BIR). A rule is either "day N of the next month" or "the last day of the next month". BIR's rule also holds December's date (January 15).
- A second table holds moved months: an agency, a month, and the date it's due instead.
- Only the Super Admin changes either table. Payroll View reads them. Delete is revoked on the rules. A moved month can be cleared, by setting it back to the rule's date or to null, never by deleting the row.
- A pure function works out a month's due date from the rule and any moved month. A second pure function gives the status (not yet due, due soon within 7 days, late, remitted or filed) from the due date, today in Manila, whether the month has an approved second cutoff, and the recorded remittance or filing.
- The Dashboard and the Payroll home page each show one line for the most urgent month that is due soon or late, through the same status function. Both use the current permission checks for what they show.

**Recorded remittances gain BIR**

- `remittances.agency` widens from the contribution kind to a new remittance agency type: SSS, PhilHealth, Pag-IBIG and BIR. The contribution kind type stays as it is, because payslip contributions use it.
- BIR uses the same rules as the other agencies: one record per month, recorded once the month's second cutoff is approved, the date not before the month's last day and not in the future, a reference number of up to 40 characters, an optional note, changeable but never removable. Once recorded, it blocks sending back that month's second cutoff, the same as today's remittances.
- In the UI and copy, BIR's record is "filed" and an agency's is "remitted".

**Monthly withholding return (BIR 1601-C)**

- A new pure function turns one month's saved payslips (read through `loadSavedPayslips`, a cutoff counting in its marked month) into the 1601-C's items 14 to 36.
- It reuses how `certificateFigures` splits pay: gross less late and undertime, a minimum wage earner's exempt pay by box, the 13th month and other benefits up to ₱90,000, de minimis (including unused leave up to 12 days), contributions, taxable pay and tax withheld.
- For one month, the 13th month and other benefits counted are those paid in that month's payslips. The year-end excess over ₱90,000 is taxable in the month it is paid. Adjustments (items 25 to 31) and penalties (items 32 to 36) are shown as ₱0, with a note that the accountant fills them in.
- The page lists each item's number, BIR's label and the amount, with a CSV of the same.

**Certificate of Compensation (BIR 2316) on BIR's form**

- BIR's official 2316 PDF (September 2021 version, one page, no fillable fields) is kept in the repo.
- `pdf-lib` is added as a dependency to write figures onto that page. The existing `@react-pdf/renderer` stays for every other PDF.
- A pure function maps one employee's certificate figures, details and year to a list of (page position, text) placements. Positions are measured once for this version of the form. Writing the placements onto the PDF is a thin step after that.
- The figures come from the same loader and `certificateFigures` the worksheets use, so the form and the worksheet show the same amounts.
- The year's file has one page per employee, sorted by last name. An employee's own file opens from their employee page. A leaver's is dated on their final pay day (PAY-26).
- A new payroll setting holds the employer's authorized signer's printed name (and title). Signature lines stay blank.
- The current worksheet view stays as the on-screen check of the figures.

**Substituted filing and Annex F**

- A pure function decides substituted filing per employee and year. They qualify when all three hold:
  - no previous-employer figures that year;
  - the year-end tax adjustment was made: their December second-half cutoff, or their final cutoff for a leaver;
  - tax due on the year's taxable pay equals tax withheld, to the centavo.

  An employee who doesn't qualify gets the reason.
- Annex F is a PDF built with the existing report PDF parts. It has the company heading, the year, and one row per qualifying employee: name, TIN, compensation, tax due, and tax withheld and remitted. Totals and blank signature and notary lines follow.

**Alphalist**

- A pure function writes the alphalist DAT text in BIR's 1604-C layout v7.0 (RMC 7-2021 Annex A): a header record, then Schedule 1 (employees with tax, D1 and C1) and Schedule 2 (minimum wage earners, D2 and C2), with the file name pattern TIN + branch + MMDDYYYY + 1604C.DAT. The field separator and any v7.3 or v7.4 changes must be confirmed against the current module before the file goes live. Until then the page says "Check in BIR's Validation Module before sending".
- A CSV with the same columns, in the same schedules, is the fallback for typing in.
- The company TIN and branch code come from the existing company details. If either is missing, the DAT download says what to add.

**Agency files (PAY-22)**

- PhilHealth: the EPRS upload CSV in the published layout (`formats.md`, removed; in git at `1605e27`).
- SSS and Pag-IBIG: a plain CSV with the agency ID number, last name, first name, middle name, the month, the employee share, the employer share and EC (SSS only).
- Each file is built from the same remittance figures as today's list (`remittanceFigures`), and lives on that agency's own page and in its card's steps.
- Each file and its page say "Unconfirmed" until PAY-22 is closed. The current CSV and PDF lists stay.

**Download tracking**

- A new table logs report downloads: the report (SSS, PhilHealth, Pag-IBIG, 1601-C, 2316, Alphalist, Annex F, 13th-month pay), the period (a month, or a year), who downloaded it and when. It's insert-only: no update, no delete.
- The existing export route handlers write a row after the permission check, before returning the file. A failed log write doesn't block the download.
- Payroll View reads the log for card steps and summaries.

**Access**

- All new tables use RLS with `has_permission`. Reading needs Payroll View. Recording a BIR filing needs Payroll Edit. Changing due-date rules, moved months and the signer setting is for the Super Admin. Every download needs Payroll Export, as today.

## Testing Decisions

A good test checks what a function returns for given inputs, or what the database allows and refuses for a given user. Never test how either gets there. Amounts are compared as `Decimal` to the centavo.

**Seam 1: pure logic, Vitest.** Each new function in `src/lib/` has a `*.test.ts` beside it. Prior art: `yearly.test.ts` (certificate figures and the year's taxable pay), `contributions.test.ts` (remittance figures) and `csv.test.ts`.

- Due dates: each rule kind, the last-day rule in February and in a leap year, BIR's December date, a moved month winning over its rule, and the status (not yet due, due soon from 7 days before, late, recorded, no approved cutoff) around Manila midnight.
- 1601-C figures: a month with a minimum wage earner, a month with the 13th month paid (under and over ₱90,000), unused leave, a month with a leaver's final pay, and that 12 months add up to the year's certificate figures for the same payslips.
- Substituted filing: each of the three reasons to fail, and a leaver who qualifies on their final cutoff.
- Alphalist DAT: the header and one record of each schedule written character for character against a hand-checked line, the file name, and minimum wage earners landing in Schedule 2.
- Agency files: column order, name splitting, EC only for SSS, and a missing ID number.
- 2316 placements: every box filled from a set of certificate figures lands on its measured position with the right text, blank boxes are left out, and the numbers are formatted as on the form.
- Card steps: each card's ticks from the facts given, late steps, the steps that drop without Payroll Export, and "Not approved yet".

**Seam 2: the database, pgTAP.** Prior art: the existing `remittances` and settings tests in `supabase/tests/`.

- The due-date rules and moved months: Payroll View reads, only the Super Admin writes, delete refused.
- The BIR filing on `remittances`: the same tests the three agencies have today (approved second cutoff required, the date checks, one record per month, change allowed, delete refused, the send-back block).
- The download log: Payroll Export inserts, nobody updates or deletes, Payroll View reads.
- The starter roles stay at 17 (`access.test.sql`).

There are no browser tests in this spec. After each ticket, check the page in the browser, using its text first, at 1440 wide, 1280 wide and on a phone, because the four-across summaries are narrow.

## Out of Scope

- Filing or paying anything for the company: submitting to eBIRForms, eFPS, My.SSS, EPRS or eSRS. The system only prepares the figures and files.
- A filled 1601-C PDF, because neither eBIRForms nor eFPS takes a file.
- The 1604-C return form itself, beyond its alphalist.
- Changing the three minimum wage earner 2316 choices (B3). They stay as built until the accountant answers.
- The exact SSS R3 and Pag-IBIG eSRS layouts, until someone gets a sample file (PAY-22 stays open).
- Late penalty amounts and interest. Taxpayer size (3.5) is for the accountant.
- Reminders by email or message. Warnings show in the app only.
- The bank payout file (PAY-10).

## Further Notes

- **Tickets.** The grill agreed on three tickets, each in its own session:
  1. The summary page, due dates and warnings, BIR on Remittances, and download tracking.
  2. The 1601-C and the agency files.
  3. The 2316 on BIR's form, the alphalist and Annex F.

  Ticket 1 comes first, because the other two add cards and steps to its page.
- **Deadlines.** The first deadlines are January's 1601-C (Feb 10, 2027) and January's remittances (February 2027). The 2316s and alphalist are due by January 31, 2027 for the 2026 year if this system's 2026 payroll is used. Otherwise they're due by January 31, 2028.
- **Unconfirmed sources.**
  - The PhilHealth upload rule comes from a 2017 notice.
  - The alphalist layout is v7.0.
  - Pag-IBIG's due date under Circular 499 wasn't readable.
  - Whether the accountant files through eFPS or eBIRForms is unknown.

  Each is on Help › Payroll › Questions for the accountant, on branch `claude/unruffled-chandrasekhar-38efe7` until it's merged.
- **Docs to update when built:**
  - `payroll-2.md`: PAY-21 and PAY-22.
  - `payroll-1.md`: PAY-10.
  - `open-questions.md`: PAY-22.
  - The Reports Help pages.
  - The `DESIGN.md` reports file.
  - `architecture/database-tables.md`.
  - The glossary, for "filed", which is already added.
