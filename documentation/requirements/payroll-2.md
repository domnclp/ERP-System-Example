# Payroll, part 2: PAY-13 to PAY-28

Late and undertime, tax, holidays, the payroll run, reports, the year-end adjustment and the Employer. PAY-1 to PAY-12 are in [payroll-1.md](payroll-1.md).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below.

| ID | Topic | Status |
|---|---|---|
| PAY-13 | Late and undertime | Built (2026-11-11) |
| PAY-14 | Withholding tax | Built |
| PAY-15 | Checking against Excel | Dropped 2026-12-19 |
| PAY-16 | Holiday calendar | Built |
| PAY-17 | Holidays and premium pay | Settled |
| PAY-18 | Pay day and pay interval | Built |
| PAY-19 | Payroll run | Built |
| PAY-20 | Corrections and adjustments | Built |
| PAY-21 | Government reports | Built, changed 2026-12-16 |
| PAY-22 | Employer share and upload formats | Employer share built; upload files built 2026-12-11, unconfirmed; layouts Open |
| PAY-23 | Year-end tax adjustment | Built 2026-11-11 |
| PAY-24 | Minimum wage | Built 2026-11-09 |
| PAY-25 | Employer | Built |
| PAY-26 | Final pay | Built |
| PAY-27 | Statutory leave | Built |
| PAY-28 | Fixed pay | Settled 2026-12-16; the switch, full and partial cutoffs, maternity leave, the leave payout and the 13th-month estimate built |

## PAY-13: Late and undertime

**Status:** Built (2026-11-11)

- Fixed pay takes no late or undertime (PAY-28).

### When it is deducted and counted

- Late and undertime are deducted while Waiting, when allowed with deduction, and when not approved.
- Both are counted in each session worked (ATT-7, Super Admin 2026-11-14) and added up into one late and one undertime request a day.
- **Late** counts from a session's start time once an arrival is past the grace period and costs the hourly rate × minutes ÷ 60.
- **Undertime** is the time left before a session's end; a next-day time out (ATT-6) has none.
- Either leaves out any short break it covers, so leaving at 14:00 is 2h 45m short.
- A session not worked adds nothing: on a half day the missed session is the half day, while the session worked is still measured.
- **Undertime** costs the hourly rate × the hours short (minutes ÷ 60, exact).
- Each is rounded once to the centavo: at ₱645 a day, 16 minutes late is ₱21.50.

### Premium days

- On a premium day the hour is priced at that day's rate less what it pays unworked: 100% on an ordinary day, 130% on a rest day or special non-working day, 150% on a special day that falls on a rest day, 100% on a regular holiday and 160% on a regular holiday that falls on a rest day.
- No DOLE rule was found for this. It follows from its holiday pay rules. Settled as built by the Super Admin, 2026-12-19.
- Checked 2026-12-19: the Omnibus Rules, Book III (Rule III Sec. 7, Rule IV Secs. 3 to 6) set the pay for working these days and say nothing about late. DOLE's handbook wasn't checked ([question D1](open-questions.md#d1-late-rate-on-premium-days)).

### Flexible schedule

- A day on a **flexible schedule** (ATT-6) has no late.
- Its undertime is the time short of the schedule's paid minutes (8 hours on Present, 4 on a half day), to the minute: 08:00 to 14:00 is 120 minutes, deducted on the day's date at its late share as above (2026-11-26).

### Overtime and waivers

- Overtime never makes up for late or undertime (Art. 88).
- Payroll Approve can excuse late or allow undertime without deduction.
- Each waiver needs a reason.
- Excusing late keeps the undertime decision and deduction independent.

## PAY-14: Withholding tax

**Status:** Built, with the year-end adjustment (PAY-23)

### Taxable pay

- BIR withholding tax is taken every cutoff from **taxable pay**: gross plus any wage differential (PAY-24), less late or undertime and the SSS, PhilHealth and Pag-IBIG that cutoff took.
- Bale doesn't lower it.

### Adjustments and the Taxable tick

- An adjustment / other counts toward it only when ticked **Taxable**, which is off by default (Super Admin, 2026-11-11).
- A deduction ticked Taxable lowers taxable pay, such as pay given by mistake on an earlier cutoff and taken back.
- The form suggests the tick from the entry's kind: back pay, missed days, allowances and drivers' extras, and overpaid pay taken back, are ticked; reimbursements, refunds of a deduction, charges and missed deductions are not; "Other pay" and "Other deduction" have no suggestion.
- The admin can change it, and the kind isn't saved (Super Admin, 2026-11-21).

### Other benefits

- The one exception is an **other benefit** (a bonus, productivity incentive, loyalty award or gift; Super Admin, 2026-11-26): it's saved as its own kind, added to pay only, never ticked Taxable (the database refuses a deduction or a tick), and never taxed on its cutoff or counted toward contributions.
- The year-end tax adjustment taxes its part over ₱90,000 with the 13th month (PAY-23).
- The payslip shows it as its own "Other benefit" line with its reason, and warns when one cutoff's other benefits alone pass ₱90,000.
- A cutoff after a leaver's final pay has no year-end tax adjustment (PAY-26), so an other benefit there warns "Paid after final pay, so no year-end tax adjustment taxes this other benefit. Ask the bookkeeper about its tax."
- It's a warning only; approval still works (Super Admin, 2026-11-26).
- A taxable adjustment also counts toward the SSS and Pag-IBIG base, and a taxable deduction lowers it; PhilHealth doesn't change (PAY-4).

### Tax table and who pays

- It uses the BIR semi-monthly withholding table in force on the cutoff's period end (seeded with the 2023 table, Payroll › Deductions).
- It looks up the table once, on the cutoff's whole taxable pay. RR 11-2018 Sec. 2.79(B) picks the bracket on regular pay and taxes overtime at that bracket's rate, so a cutoff with overtime can withhold a little more (₱1,204.10 instead of ₱1,137.45 on ₱16,000 and ₱2,000 overtime). December's year-end tax adjustment (PAY-23) gives it back. Kept as it is; the accountant is told (2026-12-15).
- Only regular employees pay it (owner, 2026-12-16; every employee paid it from 2026-11-21). Contractual and project-based pay has no withholding tax. Their pay is never charged tax by the year-end tax adjustment either (PAY-23).

### Minimum wage earners

- A **minimum wage earner** is a regular employee whose daily rate on the cutoff's last day is at or below the minimum wage in force (PAY-24, ₱645 for the office's area under Wage Order No. IV-A-23).
- Their basic, holiday, overtime and night differential pay, and any wage differential, are exempt (RA 9504, TRAIN, RR 8-2018, *Soriano v. Secretary of Finance*, 2017).
- Their other taxable pay is taxed each cutoff by the same table, with nothing off it: adjustments ticked Taxable (RR 11-2018 Sec. 2.78.1(B)(13), Super Admin, 2026-11-21).
- A deduction ticked Taxable can bring it down to ₱0, never below, since the pay it takes back was exempt (2026-11-21).
- The payslip says "Minimum wage earner: tax exempt", or "Minimum wage earner, on ₱3,000.00 taxable pay" when there is some.
- At ₱1 over the minimum they're taxed like anyone else (Super Admin, 2026-11-11, replacing the company rule of 2026-11-09).
- The payslip saves that it was a minimum wage earner's, and its earnings parts hold the exempt amounts for the Certificate of Compensation (BIR 2316).

### Withholding and records

- Tax is always withheld: the Withhold BIR tax switch was removed at go-live (2026-11-12).
- Payslips saved before 2026-11-11 keep what they had.
- The payslip, register and exports show it, and the Certificate of Compensation (BIR 2316) adds it up as tax withheld.
- The seeded table matches RR 11-2018's table from 2023 (checked 2026-11-11).

## PAY-15: Checking against Excel

**Status:** Dropped 2026-12-19 (Super Admin)

- Payroll goes live without a check against a past Excel payroll and without running beside Excel first. The plan was to match a past Excel payroll to the centavo.

## PAY-16: Holiday calendar

**Status:** Built

- A **holiday calendar** of Philippine national holidays (regular, special non-working, special working), editable each year.
- 2026 is loaded from Proclamation No. 1006 and 2027 from Proclamation No. 1427. Eid'l Fitr, Eid'l Adha and local special days are added by hand when proclaimed.
- Each cutoff shows its working days (rest days and holidays left out) and its holidays.

## PAY-17: Holidays and premium pay

**Status:** Settled

- Fixed pay gets no holiday pay or premium: its 13 fixed days cover holidays (PAY-28).

### Regular holidays

- Holidays follow DOLE (Super Admin, 2026-11-09).
- A **regular holiday**, Sundays included (except one inside a maternity leave period, PAY-27), is paid one day without work: once its date has passed it counts as **Holiday** by itself, with nothing entered, for every employee hired by then.
- A separated employee is paid holidays under these rules up to their last day of work, however late the cutoff is worked out, and nothing for one after it (final-pay ticket 03, 2026-11-24).
- While the cutoff is Open only passed holidays count; once it's sent for review every holiday in it counts, so approving early never leaves one out.
- A regular holiday is worked (Present or Half day) or Holiday, never Absent or service incentive leave.
- Following DOLE, an unworked regular holiday isn't paid to someone **absent on the last working day before it** (2026-11-09): looking back from the holiday, rest days and holidays they didn't work are skipped, up to two weeks, into the previous cutoff if needed; a day worked (a half day included, Super Admin 2026-11-14; a holiday too, so the second of two holidays in a row stays paid) or paid leave keeps it paid, and only an Absent entry blocks it, not a day left unentered.
- Someone who works the holiday is paid for it anyway.

### Special non-working days

- Special non-working days are already no work, no pay.
- A **special non-working day** is no work, no pay, and can't be marked Holiday.

### Premium on rest days and holidays

- Work on a rest day or holiday earns DOLE's **premium** on top of the day's pay: a rest day 30%, a special non-working day 30% (50% on a rest day), a regular holiday 200% in all with its holiday pay (260% on a rest day).
- Half days get half.
- On a flexible schedule, a day's regular minutes (its first 8 hours from the time in) take each calendar date's premium (Super Admin, 2026-11-25): minutes after midnight add the next date's whole rate less 100%, × the minutes ÷ the schedule's paid minutes, so Dec 24 22:00 to Dec 25 06:00 at ₱645 adds 360 ÷ 480 × ₱645 × 100% = ₱483.75 to the premium.
- The day's own date takes its premium only for its own minutes: a rest day worked 18:00 to 02:00 gets 6 of the 8 hours at 30%.

### Settings and the Holidays page

- Rest days are the payroll setting (Sunday).
- The Holidays page shows these rates as a guide, with a calculator, and lists what isn't built yet against DOLE: double holidays (2026-11-10).
- Overtime at rest-day and holiday rates and night differential are decided under PAY-11 (2026-11-11).

## PAY-18: Pay day and pay interval

**Status:** Built: enforced when a cutoff's dates are entered or changed, and when an archived cutoff is restored. The pay day picker greys out days that break the pay interval. A pay day that is now a holiday or rest day shows a notice on the cutoff, Send for review is refused until it's changed, and adding the holiday or changing the rest days says which Open cutoffs need another pay day

- The pay day is on or after the period end, at most 16 days after it (Labor Code Art. 103), and always a working day: never a rest day or holiday.
- The **pay interval** is at most 16 days (Labor Code Art. 103): the pay day is at most 16 days after the pay day of the cutoff ending the day before this one starts, and at most 16 days before the pay day of the cutoff starting the day after this one ends.
- Archived cutoffs don't count, and across a gap there's no check.
- A holiday or rest-day change that lands on an existing pay day is allowed; the cutoff is flagged and can't go to review until its pay day is changed.
- A cutoff made before these limits that breaks them can't move to another status until its dates are changed. Send for review says so.

## PAY-19: Payroll run

**Status:** Built

- The payroll run: a cutoff moves Open → In review (Payroll Edit or Payroll Approve) → Approved (Payroll Approve) → Locked (Payroll Approve).
- Payroll Approve covers every step, sending back included, without Payroll Edit (Super Admin, 2026-12-19). Changing a cutoff's dates still needs Payroll Edit, and creating a cutoff needs Payroll Create.
- A cutoff gives a payslip only to employees hired by its period end. An employee with no hire date counts as hired. An employee with attendance, bale or an adjustment entered on the cutoff still gets a payslip, so no pay is lost to a wrong hire date.
- Going back needs a reason.
- Approving saves every computed payslip and the cutoff status in one operation.
- Only the server approves, with the payslips it works out itself, so nobody can approve amounts sent from a browser (2026-12-16).
- Later changes to rates, holidays or settings never alter those payslips.
- Every move is recorded with who and when.

## PAY-20: Corrections and adjustments

**Status:** Built

### Locked cutoffs and adjustments

- A locked cutoff never changes ([adr/0006](../adr/0006-locked-cutoff-never-changes.md)).
- A mistake found later goes in **adjustments / others**: an amount paid or deducted on an open cutoff's payslip, after contributions, with a reason and a link to the cutoff it corrects.
- The same entries also take one-off charges and allowances, with no link (renamed 2026-10-31).
- The form's kinds preset Type and the Taxable tick.

### Kinds of adjustment

- **Unpaid days worked** (working days missed on an earlier cutoff) and **Overpaid days** (working days paid by mistake, a deduction) save as a basic correction and count in basic pay for the 13th month (PAY-8).
- Like a wage differential, a basic correction has no Taxable tick: it counts as taxable pay (exempt for a minimum wage earner, PAY-14) and toward contributions, and a deduction lowers both.
- **Other back pay** (an unpaid holiday or overtime) and **Other overpaid pay** don't count in basic pay. Ticked Taxable, they count toward the SSS and Pag-IBIG base, as every adjustment ticked Taxable does (PAY-4).
- A **wage differential** (PAY-24) is an adjustment the app adds itself, and it always counts as taxable pay and toward contributions.
- Maternity pay (PAY-27) adds two adjustments itself, the maternity benefit advance and the salary differential, both untaxed. The salary differential counts in basic pay for the 13th month (PAY-8).
- **Retirement pay** (PAY-26) is saved only from the final pay calculator, never from the form's kinds. It's untaxed and outside basic pay, the 13th month, contributions and the ₱90,000 other benefits.

### Written consent

- Each adjustment below ₱0, an overpaid-days correction included, has **Print consent form**: a one-page PDF the employee signs to agree to the deduction (Art. 113), with their name and job designation, the cutoff it comes out of and its pay day, the amount in figures and in words, and the reason. It needs Payroll View, and printing records nothing. Adjustments above ₱0, contributions, withholding tax and government loans have no form.
- Each one also shows **Consent signed <date>** or **Consent not signed**, the same as a bale (PAY-6): Payroll Edit enters the date once, even after the cutoff locks, and nothing warns or blocks when it's missing.

### Net pay below zero

- Net pay can't go below zero: a deduction larger than the payslip's current net pay is refused when entered (unless the employee has no payslip on that cutoff yet), and a payslip with net pay below zero for any reason is an approval blocker (Super Admin, 2026-11-21).

## PAY-21: Government reports

**Status:** Built (Pag-IBIG due on the 7th 2026-12-15; SSS R-3, PhilHealth RF-1, Pag-IBIG MSRF and STLRF official forms 2026-12-16)

### Remittance lists

- Government reports under Payroll › Reports, from approved and locked payrolls only (a cutoff counts in its marked month, PAY-3): monthly SSS, PhilHealth and Pag-IBIG remittance lists with each employee's ID number, the employee share, the employer share, EC (SSS only), the part of the employee share covered by the employer, and the total sent, flagging missing IDs, each downloadable as CSV with the same columns.
- The employee share is what the agency bills: what the payslips took plus what pay couldn't cover (Contributions not taken), shown as **Covered by employer**, so each list's total is what the agency bills (2026-11-24).
- The SSS and Pag-IBIG lists, on the page and in their PDFs, add a **government loans** section (PAY-4, 2026-11-27): each employee's payments by loan kind for the month, what was taken (remitted with the contributions) and what wasn't (not paid by the company, to check against the agency's next billing), with totals. It reads saved payslips only, and a month with no loan payments has no section. The CSV is unchanged.

### Recorded remittances

- **Recorded remittances:** once a month's second cutoff is approved, Payroll Edit records each agency's remittance on its tab of the Remittances report: the date paid (not before the month's last day, not in the future), the reference number (the SSS PRN, or the PhilHealth or Pag-IBIG receipt number; up to 40 characters) and an optional note (up to 300 characters).
- There's no amount: a remittance is the list's total.
- The tab then shows "Remitted <date>", and under it the note, who changed it last and when, and "Reference number: <reference no>".
- A record can be changed, never removed or moved to another agency or month.
- Once a month has a recorded remittance, its second cutoff can't be sent back: a correction is an adjustment on a later cutoff.
- **BIR filing** (2026-12-11): a fourth tab, BIR, records the month's Monthly withholding return (BIR 1601-C) the same way, under the same rules and the same send-back block. Its dialog says "Date filed", and the tab says "Filed <date>". BIR's record is **filed**; an agency's is **remitted**.

### Due dates

- Each agency and BIR has one due-date rule (2026-12-11): day N (1 to 28) of the next month, or the last day of the next month. BIR's rule also has December's own day in January.
- The rules start as SSS on the last day, PhilHealth on the 15th, Pag-IBIG on the 7th, and BIR on the 10th with December's on January 15. A date on a weekend or holiday isn't moved by itself.
- Pag-IBIG's day comes from the first letter of the employer's registered name (Circular 499, from August 21, 2026): A–F the 1st to the 7th, G–N the 5th to the 11th, O–Z and numbers the 9th to the 15th. The employer's name starts with A, so it's the window's last day, the 7th (Super Admin, 2026-12-15). It was the 15th until then; a migration moved a rule still on the 15th, leaving one the Super Admin had changed.
- BIR's 10th is eBIRForms' due date. eFPS is due the 11th to the 15th, so the 10th is on time either way (Super Admin, 2026-12-15; open question F3).
- Only the Super Admin changes the rules; Payroll View reads them; nothing is deleted. Moving one month's date for one agency was removed from the page (2026-12-12); a date moved before then still applies and shows "Moved from <date>".
- Each tab of the Remittances report shows the month's due date and its status: nothing due before the month's second cutoff is approved, "Due <date>" (amber from 7 days before), "Late · was due <date>" once the date passes with nothing recorded, then "Remitted" or "Filed".
- The top of Payroll shows one line for the most urgent month due within 7 days or late: the month holding the earliest such due date, with the agencies due in it. It needs Payroll View and goes away once that month is recorded (2026-12-11).

### Monthly withholding return (BIR 1601-C)

- **The BIR 1601-C tab** of Government remittances (2026-12-11; moved from its own page 2026-12-12) lists a month's Part II, items 14 to 36 of the January 2018 form, each with its number, BIR's label and the amount, for typing into eBIRForms or eFPS from top to bottom. A CSV with the same items needs Payroll Export, and its download is logged. BIR's own form, filled, is in the Export menu too (Official forms, below); neither eBIRForms nor eFPS takes a file.
- It reads the saved payslips of the cutoffs marked that month (PAY-3) and splits pay as the Certificate of Compensation (BIR 2316) does. Each employee's month is their year's figures to the month less their year's figures to the month before, so the 12 months add up to the year's 2316 figures.
- Item 14 is pay earned (gross less late and undertime), adjustments and the 13th month paid. Items 15 and 16 are a minimum wage earner's exempt pay by box; 17 the 13th month and other benefits up to ₱90,000 for the year; 18 de minimis (unused leave up to 12 days); 19 the employee's contributions; 20 the other non-taxable pay. Item 22 is taxable compensation and 25 the tax withheld.
- The 13th month counts once paid: the 13th-month payment in December, or a leaver's at final pay in that month. The 13th month and other benefits over ₱90,000 are taxable in the month the year's total passes it.
- Item 23 is the taxable compensation of employees, other than minimum wage earners, with no tax withheld so far that year (under the 0% bracket). To confirm with the accountant.
- Adjustments (items 26, 28, 29) and penalties (32 to 34) show ₱0 in a box marked for the accountant to fill in; the totals after them (27, 30, 31, 35, 36) are worked out from those zeros.

### Report cards

- Each row on Reports & Exports (PAY-10) shows the name and status ("Due December 31, 2026", "Late · was due December 10, 2026", Remitted, Filed, Paid, Downloaded or Not approved yet), its figures, how many steps are done, the next step and its link. SSS, PhilHealth and Pag-IBIG show the employee share (with what was covered by employer) and the employer share (with SSS's EC), from saved payslips. BIR 1601-C and BIR 2316 show the tax withheld; 13th-month pay its total. Show more opens the numbered linked steps and View. A done step says who did it and when. A late row has a red border, and its next step is red.
- A step ticks only from what the system sees; clicking it opens the page where the work is done. A download counts only once made after the cutoff it waits on was approved.
- SSS, PhilHealth and Pag-IBIG: the month's second cutoff approved, every employee has the ID number, the list or upload file downloaded (PAY-22), the remittance recorded. Amounts: the month's employee share and employer share.
- BIR 1601-C: the month's second cutoff approved, the figures downloaded, the filing recorded. Amount: the month's tax withheld. View opens the BIR 1601-C tab of Government remittances.
- 13th-month pay: December 1–15 approved, the 13th-month payslips downloaded, paid by December 24 (PAY-8). Status "Paid" once paid.
- BIR 2316: December 16–31 approved, every employee has a TIN, the BIR 2316 forms downloaded, due January 31. Status "Downloaded" once downloaded. Amount: the year's tax withheld.
- Alphalist: December 16–31 approved, the DAT file, a schedule CSV or the 1604-C form downloaded, due January 31. Status "Downloaded" once downloaded. The TIN step counts employees with no TIN, and the Alphalist tab flags them.
- Annex F (due February 28): December 16–31 approved, every qualified employee has a TIN, Annex F downloaded. Status "Downloaded" once downloaded. No amount. When the download is the next step, it says how many employees qualify (Payroll Export). The Annex F tab lists who doesn't, with the reason.

### Substituted filing and Annex F

- The system decides **substituted filing** for each employee and year (2026-12-11; RR 11-2018 Sec. 2.83.4). They qualify when all three hold:
  - no previous employer's figures were entered for that year (PAY-23), even ₱0 ones;
  - the year-end tax adjustment was made: on December 16–31, or on a leaver's final cutoff (PAY-26);
  - tax due equals this employer's tax withheld for the year, to the centavo.
- Anyone who doesn't qualify gets the first reason that fails, in that order.
- Payroll › Reports › Year-end reports › Annex F (Payroll View) lists everyone paid that year with "Qualifies" or "Doesn't qualify" and the reason. Amounts and totals show for the qualified only, so they match the PDF.
- **Annex F** is the certified list for the notary, as a PDF (Payroll Export; the download is logged). Each qualified employee has a row: name, TIN, amount of compensation (the 2316's gross compensation from this employer), tax due, and tax withheld and remitted. The totals follow, then the declaration under the penalties of perjury, a signature line and the notary's lines, all blank to fill in by hand.
- A qualified employee missing a TIN is flagged on the page, on the card and in the PDF.

### Alphalist (BIR 1604-C)

- Payroll › Reports › Year-end reports › Alphalist lists the year's employees for the Annual information return (BIR 1604-C), from the same figures as the Certificate of Compensation (BIR 2316) (2026-12-11).
- **Schedule 1** lists employees with tax; **Schedule 2** lists anyone who was a minimum wage earner at any point in the year, with the statutory minimum wage per day, month and year (the daily rate × 313 ÷ 12 a month, × 313 a year, PAY-4).
- With Payroll Export: the DAT file for BIR's Validation Module, named TIN + branch code + 12312026 + 1604C.DAT, and one CSV per schedule with the same columns and a totals row, to type in from. Once December 16–31 is approved, BIR's own 1604-C form too (Official forms, below). Each download is logged as the alphalist's for the year.
- The DAT file needs the company's TIN with its branch code on the Employer page; without it, the page and the download say to add it. The CSVs download either way.
- The fields follow RMC 25-2024 Annex A, BIR's latest published 1604-C layout: the v7.0 layout plus substituted filing (Y/N), the PERA tax credit (always ₱0) and Schedule 2's basic minimum wage. BIR doesn't publish the separator, quoting or line endings, so the file uses commas, text in double quotes and CRLF, and the region code is left blank. The page says "Check in BIR's Validation Module before sending".
- December's withholding is split as the form asks: tax withheld before the year-end tax adjustment, withheld by it, and refunded by it. Everyone is listed as Filipino; regular employees as R, contractual and project-based as CP; a leaver's reason as R (retired), D (deceased) or T (any other), and NA for employees who didn't leave.
- Substituted filing is Y when the employee had no previous employer that year, the year-end tax adjustment was made, and tax due equals tax withheld (RR 11-2018).

### Certificate of Compensation (BIR 2316)

- Anyone with Payroll View sees it (2026-11-24); and the year's Certificate of Compensation (BIR 2316) figures per employee (pay earned, which is gross pay less late and undertime, adjustments / others, 13th month, contributions, taxable compensation, tax withheld) with a CSV.
- Taxable compensation is the year's taxable pay with this employer (PAY-23): what each payslip taxed, plus the part of the 13th month and other benefits (unused leave past 12 days included) over ₱90,000, with a previous employer's figures in their own columns, so adjustments not ticked Taxable and a minimum wage earner's exempt pay stay out (2026-11-11).

### The 2316 on BIR's form

- **BIR 2316 forms (PDF)** (2026-12-11) fills each employee's 2316 onto BIR's own PDF, the September 2021 (ENCS) version, kept in the repo. One page per employee, sorted by last name. It needs Payroll Export, and it's the 2316 card's download.
- Its figures are the worksheet's: the same loader and lines, so the form and the worksheet never disagree. The worksheets and the CSV stay as the check.
- It fills the year, the period (from the hire date or January 1, to the separation date or December 31), Part I (TIN, name, RDO code, registered address and its ZIP code (2026-12-15, REC-5), birthday, contact number, the statutory minimum wage and the minimum wage earner box), Part II (the Employer's TIN with branch code, registered name, address, ZIP and Main employer), Part IV-A and Part IV-B. A TIN without a branch code prints the head office, 00000.
- Boxes with nothing to say stay blank: a ₱0 detail line, a tax due not yet worked out, a missing TIN, a contact number that doesn't fit its 11 boxes. The summary totals print at ₱0. Part III (previous employer) and the PERA tax credit stay blank.
- The signatures stay blank. The **BIR 2316 signer** (name and title, set by the Super Admin on the Employer page) is printed under the employer's line, and the employee's name under theirs.
- Each employee's own form downloads from their employee page (Payroll Export): last year's until the end of February, then this year's so far. A leaver's is their final pay's year, with Date Signed on that pay day (PAY-26). One employee's form isn't logged as the year's download.

### Minimum wage earners on the 2316

- **A minimum wage earner's exempt pay** gets the form's own boxes on the worksheet and in the CSV (Super Admin, 2026-11-22; RR 11-2018): statutory minimum wage (full days, half days, paid leave and wage differentials, less those payslips' late and undertime and their contributions, which have their own box), holiday pay (holidays and all premium, rest-day premium included), overtime pay and night shift differential.
- They add up only the payslips where the employee was a minimum wage earner, and the "Minimum wage earner" box is Yes when any payslip that year was one.
- Whatever non-taxable pay is left goes on "Salaries and other forms of compensation", so the boxes add up to gross compensation.
- No employee gets hazard pay, so the worksheet has no hazard pay box.
- Part I and the CSV also show the statutory minimum wage rate per day and per month for anyone who was a minimum wage earner that year: the daily rate on their year's last minimum wage payslip, and that × 26 days, the company's month (PAY-4).
- They're blank for everyone else (Super Admin, 2026-11-22).

### Leavers and pending confirmation

- A leaver's own 2316, on BIR's form and dated on their final pay day, opens from their employee page (PAY-26).
- The contributions and rest-day premium choices wait for the bookkeeper's confirmation.

### Official forms

- An **official form** (2026-12-16) is an agency's or BIR's own published PDF with our figures drawn on it, the way the 2316 is filled. Each is kept in the repo, named by form and version. The lists, CSVs and upload files stay as they are.
- It reads the same remittance figures as the list (`loadRemittances`, `remittanceFigures`). Amounts print as the list shows them, the employee share including what was covered by employer.
- It's in the agency tab's Export menu once the month's second cutoff is approved, and needs Payroll Export. Its download is logged as that agency's download for the month, so the card's download step ticks.
- The employer's header comes from the Employer page. Every certification prints the **BIR 2316 signer**'s name and title; signatures and dates stay blank.
- Employees are sorted by last name, over as many pages as the form's rows need, with each page's totals on it and the grand total on the last page.
- An employee with no ID number is listed with the box blank; the card's missing-ID warning stays.
- Boxes with nothing to say are left blank, never "N/A". Text is in capitals, and letters the form's font can't show lose their accent (ñ is kept). Long text shrinks to fit its box.
- The payment details come from the recorded remittance: its date and reference number, with the list's total as the amount paid. They're blank until it's recorded.
- **SSS R-3**, the Contribution Collection List REV. 08-99, US Letter landscape: "R-3 (official form)" on the SSS tab, only in March, June, September and December, once that month's second cutoff is approved. It's quarterly: it reads the quarter's three months, and its download is logged as SSS's for the quarter's last month. It's refused while a cutoff in the quarter's first two months isn't approved, so no month's figures can still change. Only the form page is used, not the instructions page. SSS's PDF is encrypted against changes, so the repo keeps its form page decrypted once.
- The R-3 header fills the SSS employer number, registered name, phone, address with ZIP code, employer type Regular (its circle shaded) and the quarter ending (MM YYYY). Page N of N is on every page.
- R-3 rows, 15 a page, one per employee with SSS in any month of the quarter: the 10-digit SS number; the surname with the name extension after it, as the form's example writes it ("SAN JUAN JR."), the given name and the middle initial; SS for the 1st, 2nd and 3rd month (the employee and employer shares, which include the MPF part, as SSS bills it); EC for each month; and the separation date (MMDDYYYY) when the employee left in the quarter. A month the employee isn't on the list is blank. Amounts print in whole pesos, one digit a cell, as the form's sample shows; an amount with centavos prints in full across the cells. "Nothing follows" goes on the line after the last employee, unless the last page is full.
- Each R-3 page has its totals per month. The last page has the grand total per month (SS, EC and both) and, for each month with a recorded SSS remittance, its payment details: the reference number in TR/SBR no., the date paid and the amount paid (the month's list total). "Certified correct and paid" prints the BIR 2316 signer's name and designation. The adjustment type stays blank.
- **PhilHealth RF-1**, the Employer's Remittance Report revised February 2014: "RF-1 (official form)" on the PhilHealth tab. It fills the PhilHealth employer number, TIN (no branch code), registered name, address with ZIP code, phone and email, employer type Private, report type Regular and the applicable period (MM-YYYY).
- RF-1 rows, 10 a page: the PIN; only for an employee with no PIN, their last name, first name, name extension, middle name, birth date and sex (sex needs Employees View); the PhilHealth salary of the EPRS file in the salary bracket column; PS and ES; and the EPRS status (S, NE or NH) with its effectivity date. An active employee has no status. Contractual or project-based pay on the list only for a loan is left off: it has no PhilHealth.
- Each RF-1 page has its employee count, the subtotal's PS and ES, and PS + ES in the box under them. The last page adds the grand total's PS and ES.
- The RF-1 summary has the applicable period and the number of employees, then the remitted amount, the receipt number and the transaction date once the remittance is recorded. Prepared by is the Employer page's Prepared by.
- **Pag-IBIG MSRF**, the Membership Savings Remittance Form HQP-TMF-381 V07 (08/2024), US Letter landscape: "MSRF (official form)" on the Pag-IBIG tab. Its header fills the Pag-IBIG employer ID, the registered name, the address with ZIP code, the contact number and the email.
- MSRF rows, 12 a page as the PDF has them (the Excel version has 16): the MID number; the last name, first name, name extension and middle name, each cut to the form's 20 characters; PERCOV (YYYYMM); the monthly compensation, which is the month's SSS and Pag-IBIG base from the second cutoff's payslip (gross pay on a payslip saved without it); the ER share; and the EE share. The MP2 account number, the membership program and the remarks stay blank: no one here has MP2 savings, and the PDF prints no program code. Contractual or project-based pay on the list only for a loan is left off, and so is an employee with no Pag-IBIG share for the month, such as a leaver whose final pay falls in a later month.
- The MSRF has no page totals. Total remittance, the list's EE and ER shares together, prints on the last page only. The PDF has no certification, so no signer prints. Loans go on the STLRF, not the MSRF.
- **Pag-IBIG STLRF**, the Short-Term Loan Remittance Form HQP-TMF-382 V06 (06/2026), US Letter landscape: "STLRF (official form)" on the Pag-IBIG tab, only in a month with a Pag-IBIG loan payment taken from pay. It has one set of pages for each loan kind, multi-purpose loan (MPL) then calamity loan (CAL), since each is its own payment. Each page's header has the MSRF's employer lines, the loan type and that kind's total. The employer ID and MID numbers print without hyphens or spaces, as the form's guide asks.
- STLRF rows, 14 a page, one per loan, so two loans of one kind get two rows, and so does a loan archived and replaced mid-month, each cutoff's share on its own loan's row (Super Admin, 2026-12-16): the MID number, the loan's application number (blank when it has none, to write in by hand, PAY-4), the last name, first name, name extension and middle name, and the amount taken. Following the guide, Ñ prints as N and the name extension has no period (JR). An amount not taken is left off the form and stays in the list's Not taken column; a loan with nothing taken has no row. The remarks stay blank.
- The STLRF has no page totals and no certification, so no signer prints. The kind's total in the header is the only total.
- The V06 form's guide says Pag-IBIG takes the STLRF only as an Excel file, for payment at a branch. The PDF is the company's printed copy. The Excel version stays out of scope (PAY-22).
- **BIR 1601-C**, the Monthly Remittance Return of Income Taxes Withheld on Compensation, January 2018 (ENCS), both pages, folio: "1601-C (official form)" on the BIR 1601-C tab, once the month's second cutoff is approved. It reads the tab's withholding return, not the remittance figures. Its download is logged as the 1601-C's for the month, like the CSV. A filed return is the eBIRForms or eFPS submission; the PDF is a working copy, or for a manual filing.
- 1601-C Part I fills the month (MM/YYYY), any taxes withheld (Yes when item 25 isn't ₱0, else No), the TIN with its branch code (00000 when the Employer page has none), the RDO code (three digits), the registered name, the registered address over its two lines, the ZIP code, the contact number (the Employer page's first number, digits only), the email and category Private. Every box holds one character a cell; text too long for its cells prints across them, shrunk. Items 2 (amended return), 4 (sheets attached) and 13 (tax relief) stay blank.
- 1601-C Part II prints items 14 to 36 as the tab has them, one digit a cell, with the centavos after the form's decimal point. The ₱0 adjustments (26, 28, 29) and penalties (32 to 34) print as 0.00 for the accountant to correct by hand. A negative amount, such as item 25 in a December when year-end refunds pass the month's withholding, prints with a minus sign in the cell before its digits; the accountant corrects it by hand (Super Admin, 2026-12-16). The declaration prints the BIR 2316 signer's name and title in the For Non-Individual box. Part III, the payment details, stays blank.
- 1601-C page 2 fills the TIN and name. Schedule I stays blank.
- **BIR 1604-C**, the Annual Information Return of Income Taxes Withheld on Compensation, January 2018 (ENCS), one folio page: "1604-C (official form)" on the Alphalist tab of Year-end reports, once December 16–31 is approved. The download is refused while any of the year's cutoffs isn't approved, since its month's tax would be missing. Its download is logged as the alphalist's for the year, so the Alphalist step ticks on it or on the DAT file. It's filed with the alphalist's DAT file.
- 1604-C Part I fills the year, the TIN with its branch code, the RDO code, the registered name, the address over its two lines, the ZIP code, category Private, top withholding agent No, the contact number and the email, as the 1601-C does. Item 11 is Yes when December 16–31's year-end tax adjustment refunded anyone (a December 16–31 payslip with negative withholding tax), with item 11A set to that cutoff's pay day, and No otherwise. A leaver's refund at final pay earlier in the year doesn't count: 11A has room for one date. Items 2 (amended return), 3 (sheets attached), 12 and 13 stay blank.
- 1604-C Part II has one row per month: the date filed and reference number (in the TRA/eROR/eAR box) from the month's recorded BIR filing, blank when none is recorded; the taxes withheld, which is that month's 1601-C item 25; adjustment and penalties ₱0; and the total amount remitted, which equals the taxes withheld. Then the year's totals. The drawee bank stays blank. The declaration prints the BIR 2316 signer's name and title; signatures stay blank.

## PAY-22: Employer share and upload formats

**Status:** Employer share built; upload files built 2026-12-11, unconfirmed; layouts Open

- The employer's share of SSS, PhilHealth and Pag-IBIG, and each agency's own upload format.
- The employer share and EC are worked out from the contribution tables and saved with each payslip (PAY-4).

### Upload files

- Each agency's tab on Remittances has the month's **upload file** in its Export menu, beside the PDF and CSV lists and the official form (PAY-21), which stay as they are.
- Each file is built from the same remittance figures as the lists (`remittanceFigures`). The employee share includes what was covered by employer.
- **PhilHealth:** the EPRS upload CSV in the layout of PhilHealth's 2017 EPRS advisory, with no header row: PIN (12 digits, no dashes), monthly basic salary (the one PhilHealth was looked up on, or gross pay on payslips saved before v9), status, effectivity date and birth date, dates as MM/DD/YYYY. The status is S when the employee separated that month, NH when hired that month, NE when the month's gross pay is ₱0, and A otherwise. The effectivity date is the separation or hire date, or the month's first day for NE.
- **SSS:** a plain CSV, to check against the contribution list My.SSS fills in.
- **Pag-IBIG:** a plain CSV, until someone gets the eSRS template. Pag-IBIG stops over-the-counter payments on March 1, 2027 (Circular 499), so the accountant needs eSRS access before then ([FIRST-PAYROLL.md](../FIRST-PAYROLL.md) step 2).
- The plain CSV columns are: agency ID number, last name, first name, middle name, month, employee share, employer share, and EC (SSS only).
- An employee with no agency ID number stays in the file with the number blank. That agency's card and Export menu say how many have none.
- The files need Payroll Export. Each download is logged as that agency's download for the month (PAY-10), the same as the lists, so the card's download step ticks on either.
- Each file's name ends in "unconfirmed", and its Export menu item says "Unconfirmed", until a real upload works and the layouts are confirmed (open question PAY-22).

## PAY-23: Year-end tax adjustment

**Status:** Built 2026-11-11

### Who gets it and when

- The **year-end tax adjustment** (Super Admin, 2026-11-11; RR 11-2018).
- The cutoff marked as December's second half squares each regular employee's withholding tax with the tax due on the year's pay.
- A separated employee gets it on their **final cutoff** only (PAY-26), never on their other cutoffs.
- A contractual or project-based employee gets it only when tax was withheld from their pay as a regular earlier in the year, and only as a refund: tax still due is never taken (owner, 2026-12-16). The year's taxable pay counts their non-regular cutoffs as ₱0.
- Like December's, it waits for the year's earlier cutoffs to be approved.

### The year’s taxable pay

- **The year's taxable pay** is the taxable pay on that employee's saved payslips for the year, plus this cutoff's, plus the excess over ₱90,000 of the 13th month paid that year (the 13th-month payment plus any paid at final pay, or the 13th month earned when the year has no payment; PAY-8), other benefits (PAY-14), a 13th-month shortfall paid that year and unused leave past 12 days (PAY-9), plus their previous employer's taxable pay.
- Each payslip saves its other benefits from v17; older payslips have none (ADR 0006).
- Cutoffs where they were a minimum wage earner add only their taxable pay outside the exemption (PAY-14, 2026-11-21); cutoffs where they were contractual or part-time before 2026-11-21, or contractual or project-based from 2026-12-16, add ₱0.

### Tax due, refunds and shortfalls

- **The tax due** comes from the annual BIR table, a dated setting under Payroll › Deductions with versions like the semi-monthly one, seeded with TRAIN's 2023 table (₱0 up to ₱250,000; 15% over ₱250,000; ₱22,500 + 20% over ₱400,000; ₱102,500 + 25% over ₱800,000; ₱402,500 + 30% over ₱2,000,000; ₱2,202,500 + 35% over ₱8,000,000).
- From it come off the tax already withheld this year and the previous employer's tax withheld.
- The result is that cutoff's withholding tax line, with its working under it ("Tax on ₱312,400.00 for the year: ₱9,360.00, less ₱8,900.00 withheld").
- Too much withheld is refunded there as a negative amount that raises net pay; too little is taken in full, with the usual warning if net pay goes below zero.

### Previous employer

- **Previous employer:** for someone hired during the year, the employee page holds that year's taxable pay and tax withheld from their previous employer's Certificate of Compensation (BIR 2316).

### Order of cutoffs and the 2316

- The cutoff can't go for review while an earlier cutoff of the year isn't approved, and its payslips say which.
- For the same reason, an approved cutoff can't go back while a later cutoff of the year is approved or locked: send the later one back first, or, once it's locked, correct with an adjustment (2026-11-21).
- The Certificate of Compensation (BIR 2316) uses the same taxable pay, and its 13th month box the same 13th month paid (PAY-21).

## PAY-24: Minimum wage

**Status:** Built 2026-11-09

### The setting and the floor

- The **minimum wage** is a dated setting under Payroll › Deductions, one amount per start date; a cutoff uses the one in force on its period end.
- A regular employee's daily rate can't be below it (owner, 2026-12-16; it covered every employee from 2026-11-21): a lower new rate is refused ("A regular's daily rate can't be below the ₱645 minimum wage."), and a cutoff with a regular below it shows a payslip blocker and can't go for review.
- A contractual or project-based employee's daily rate may be below it. This is an accepted risk ([open questions](open-questions.md#known-risks)).
- Changing someone to Regular is refused while their rate today or a later one is below it ("Their daily rate is below the minimum wage. Raise it before making them regular.").
- Saving a new minimum raises every regular below it to the minimum from the next cutoff's first day (or the day after the last cutoff) and says who. Your own record is left for another admin (ACC-3).
- A minimum wage in force on any day of a cutoff that is In review, Approved or Locked can't change or be archived (2026-12-16): "The cutoff ending Jan 15, 2026 used this minimum wage, so it can't change. Add a new one from a later date instead." A new one can start on any date except one that a cutoff In review would use: "The cutoff ending Jan 31, 2026 is in review and would use this minimum wage. Send it back to Open first."

### Wage differential

- When a minimum starts inside a cutoff, that cutoff stays as it is and the next one adds a **wage differential** for each employee who was a regular below it on that cutoff (the type its approved payslip saved, else their type today): every unit paid from the start day (full days, half days, service incentive leave, paid holidays, approved overtime) at the difference, with the working as its reason ("Minimum wage ₱695.00 from Nov 10: 4.5 days and 2 overtime hours at ₱50.00 more.").
- It's taxed and counts toward contributions, in the month it's paid.

## PAY-25: Employer

**Status:** Built

- The **Employer** (Super Admin, 2026-11-09): the business as BIR sees it, a sole proprietorship under the Proprietress's name and TIN.
- The **Employer** screen (in the sidebar, between Admins and Roles) holds its registered name, business name, TIN with branch code (checked like an employee's TIN), registered address, ZIP code (4 digits) and RDO code (up to 3 digits), and picks the payslip's two signatories from the live admins:
- **Approved by** (the Proprietress) and **Prepared by**.
- Anyone with Payroll View or Users View sees it (ACC-5); only the Super Admin changes it.
- The payslip PDF's signature names come from it, not from role names; an archived signatory drops off.
- The name on top of the payslip and register PDFs is its business name (the registered name if there's none) (Super Admin).
- The BIR 2316 forms print the tax details, and the **BIR 2316 signer**'s name and title under the employer's signature line (2026-12-11).
- It also holds the **Office place**, a Google place where each new itinerary starts and ends (ITIN-8). Only the Super Admin changes it.
- It holds the company's **Phone numbers** (free text, up to 100 characters) and **Email**, for the certificate of employment's letterhead (2026-12-14). Anyone with Employees View reads the letterhead: business name, address, phone numbers, email and the Approved by signatory's name. The rest stays Payroll View only.

## PAY-26: Final pay

**Status:** Built

### The final cutoff

- **Final pay** (Super Admin, 2026-11-21 and 2026-11-24; LA 06-2020).
- Each separated employee has one **final cutoff**: the earliest cutoff not yet approved that ends on or after their last day of work.
- When the cutoff holding the last day is still open, that's it; when it's approved, the next one not yet approved is.
- They're on it even with nothing entered.

### What the final payslip holds

- Their payslip there is their final pay: what they earned up to the last day of work, holidays included (PAY-17), the whole remaining service incentive leave balance in cash (PAY-9), the 13th month for the year so far, less the 13th-month payment when it came first (PAY-8), and the year-end tax adjustment (PAY-23).
- The 13th month line counts in gross and net pay but stays out of basic pay, contributions and the payslip's taxable pay; the year-end adjustment taxes the year's whole 13th month over ₱90,000, this line included, once.
- On fixed pay, the final cutoff pays the fixed day count up to the last day of work, and no unused service incentive leave (PAY-28).

### Contributions

- When the final cutoff is a month's first cutoff and the last day of work is in that month, it works out the whole month's contributions like a second cutoff (full SSS, PhilHealth on the monthly basic salary, Pag-IBIG, employer share and EC), and the leaver isn't on that month's second cutoff.
- A final cutoff in a later month takes no contributions, even when it has pay such as a wage differential, and says so: "No contributions: the last day of work was in an earlier month."

### Government loans

- Final pay takes that month's government loan payment (PAY-4). On a month's second cutoff it takes what the first cutoff left; on a month's first cutoff it takes the whole month, as contributions do; in a later month than the last day of work it takes only SSS loans, from the pay month.
- An SSS loan's final pay also takes its months left after the pay month × its monthly amount, as far as net pay covers (SSS Circular 2025-004; Super Admin 2026-12-14, open question A6). The system keeps no balance, so the admin checks the figure against SSS's billing. What it can't take shows as not taken on the loan's line, and the final payslip warns the admin "Final pay couldn't take ₱9,150.00 of the SSS loan balance. Report the rest to SSS by November 30, 2026.": the last day of the month after the last day of work. On the SSS loans remittance list, that amount is the loan's not taken: report it to SSS rather than wait for the next billing.
- A Pag-IBIG loan takes that month's payment only; Pag-IBIG bills the rest to the leaver. The final payslip notes its months left: "The agency bills the rest of each government loan to them: Pag-IBIG multi-purpose loan, 1 month left." No note when none are left. An SSS loan is in this note only when final pay took none of it.

### Heading and notices

- The payslip and its register row are headed "Final pay · Resigned · Last day of work: September 2, 2026".
- For Laid off it notes "Laid off: separation pay may be due. Enter it as an adjustment."
- For Retired it notes "Retired: work out retirement pay below."

### Retirement pay

- On a Retired employee's final payslip, while the cutoff is open, an admin with Payroll Edit sees a retirement pay calculator (RA 7641; the company has no retirement plan).
- They qualify when they're aged 60 or more on the last day of work and have at least 5 years of service. Past the 65th birthday, the compulsory age, an employee kept on by agreement still qualifies (RA 7641; Super Admin 2026-12-14), and the calculator notes "Past 65, the compulsory retirement age. Retirement pay is still due to an employee kept on by agreement."
- Years of service run from the hire date through the last day of work. A part-year of 6 months or more counts as a whole year.
- The amount is 22.5 × the payslip's daily rate × years of service, rounded half-up to the centavo.
- When they don't qualify it says why: "Birthday not set", "Hire date not set", "No daily rate on the cutoff's last day", "Under 60" or "Less than 5 years". An admin can still enter an adjustment by hand.
- **Add** saves a retirement pay adjustment (PAY-20) with the reason "Retirement pay (RA 7641): 13 years × 22.5 days × ₱700.00". The server works the amount out again; it never takes it from the page. Once added, the calculator shows it's added.
- An employee has one retirement pay at a time. A second is refused until the first is removed.
- The payslip page, PDF and sheet label it "Retirement pay". It's untaxed (NIRC Sec. 32(B)(6), pending open question F1), so it's in the 2316's non-taxable "salaries and other forms of compensation" box and the alphalist's matching column.

### After approval: changes and rehires

- Approval saves the final pay mark, the reason and the last day of work with the payslip; once saved, the last day of work can't change to another date.
- Going back to Active is still allowed and clears it; the saved payslip stays.
- Separated again with another date is refused too, unless there's attendance after the saved last day of work (a rehire): "Juan's final pay is approved with September 2, 2026 as the last day of work. To change it, send that cutoff back first. A rehire needs attendance after that day."
- The same date again is allowed and gets no second final pay.
- A rehire who leaves again gets a new final cutoff (decision 22).
- A later cutoff can still pay a leaver an adjustment, with its tax, and nothing else.

### Where final pay stands

- The employee page says where final pay stands: "Final pay: on the Sept 1–15 cutoff.", "Final pay: paid on the Sept 1–15 cutoff.", or "Final pay: no cutoff yet. Due by October 2." (30 days after the last day of work, decision 23).
- When the final cutoff's pay day is more than 30 days after the last day of work, its Needs attention says "Juan Dela Cruz's final pay is due by October 2." (none at exactly 30 days).
- It's a notice only:
- Send for review and approval still work.

### The leaver’s 2316

- Once the final payslip is approved, that line links to the leaver's **Certificate of Compensation (BIR 2316)** worksheet (with Payroll Export): the year's 2316 worksheet for that employee alone, from their saved payslips, dated on the final cutoff's pay day, to hand over with the last pay (RR 11-2018 Sec. 2.83.1).
- Before approval there's no link.

## PAY-27: Statutory leave

**Status:** Built: paternity, solo parent, Confidential leave, special leave for women, the maternity leave allocation, the maternity leave period and maternity pay

### Rules for every kind

- **Statutory leave** (Super Admin, 2026-11-24; statutory-leaves spec).
- Paid leave the law gives on top of the leave benefit (PAY-9), each its own attendance kind, picked on the sheet on a working day.
- Each day waits as a day request for Payroll Approve (ATT-6, ATT-9).
- No statutory kind counts as an absence, so none cancels a regular holiday after it (PAY-17).
- The database refuses a day nobody qualifies for, with a refusal that names the detail to fix on the employee page (REC-7).

### Paternity leave

- **Paternity leave** (RA 8187): a married man, on or after a recorded delivery that isn't archived, 7 working days per delivery, his first 4 deliveries only; a day belongs to the latest delivery on or before it.
- Paid one day each, like a day worked, as paid leave in the earnings parts; it counts as basic pay for the 13th month (PAY-8).
- The payslip, its PDF and the register CSV show a Paternity leave line with its days (PAY-12).

### What the sheet and the Leave table show

- The sheet and the employee page's Leave table show only the statutory kinds someone can have (Super Admin, 2026-11-25): paternity leave for a married man, solo parent leave for a solo parent, special leave for women, Confidential leave and maternity leave for a woman, the maternity leave allocation once a delivery is recorded that her own maternity leave doesn't cover, plus any kind they took this year.
- Waiting on the hire date, a delivery or days left doesn't hide a kind.
- On the sheet the kind shows its days left, or is greyed out with the reason, and the Leave requests card shows a tab only for these kinds; the picker learns this without seeing anyone's personal details.
- The Leave table shows Paternity leave, to Payroll Approve only: 7 allowed per delivery, and the days used and left for the latest delivery on or before today.

### Solo parent leave

- **Solo parent leave** (RA 11861): someone marked a solo parent (REC-7), on a date at least 6 months after the hire date, 7 working days a year, starting again in January and not carried over.
- A missing or expired solo parent ID is a warning on the employee page, never a refusal.
- Paid, shown and counted for the 13th month like paternity leave, with its own Solo parent leave line.
- The Leave table shows it, to Payroll Approve only, with the ID warning as its note.

### Confidential leave

- **Confidential leave** (RA 9262 Sec. 43): a woman, 10 working days a year with full pay, plus the extra days a protection order gives that year.
- Payroll Approve enters the extra days under the Leave table, each with the protection order's reference and nothing else, and archives a wrong entry.
- The law keeps these records confidential (Sec. 44), so it's stored as its own kind and shown only as "Confidential leave" on the sheet, requests, register, payslip, PDF, exports and the Leave table; nothing shown says why.
- Only Payroll Approve reads the extra days.
- Paid, shown and counted for the 13th month like paternity leave, with its own Confidential leave line.
- The Leave table shows it, to Payroll Approve only.

### Special leave for women

- **Special leave for women** (RA 9710 Sec. 18): a woman recovering from surgery for a gynaecological disorder, on a date at least 6 months after the hire date, for up to 2 months from the leave's first day.
- The first day starts an unbroken run of this kind: rest days, holidays off work and other leave in between don't break it, while a working day with anything else (or nothing) does, so the next day of it starts a new leave.
- A day 2 months or more after the first day is refused (a leave from Mar 2 ends on May 1).
- Paid, shown and counted for the 13th month like paternity leave, with its own Special leave for women line.
- On the sheet it shows the working days left to its last day.
- The Leave table shows it, to Payroll Approve only, with the days used and no yearly days.

### Maternity leave allocation

- **Maternity leave allocation** (RA 11210 Sec. 6): up to 7 of a mother's maternity days, given by her written notice to the child's father (married or not) or a caregiver.
- Anyone can take it, of any sex or civil status, on a working day on or after a delivery recorded on their employee page, 7 days per delivery.
- The mother can't take it for her own delivery: a delivery her maternity leave period covers gives her none.
- The 7 days are the mother's in all, so when the same delivery date is recorded on more than one employee, their days for it share the 7 (Super Admin, 2026-11-25; two unrelated births on the same day would share them too).
- Each day is paid at the daily rate, like paternity leave (Super Admin, 2026-12-15; IRR of RA 11210, Rule VIII: leave with pay from the employer). Whether SSS pays any of it back is still to confirm (open-questions.md, C3).
- It isn't an absence, so a holiday after it is still paid.
- The payslip shows its days on its own Maternity leave allocation line. A payslip saved before v21 (2026-12-15) shows them at ₱0, as it paid them.
- The Leave table shows it, to Payroll Approve only, with the days used and no yearly days.

### Maternity leave

- **Maternity leave** (RA 11210): a woman, recorded once by Payroll Approve as a period on the employee page: its first day, its length in calendar days (105; 120 for a solo parent, REC-7; 60 after a miscarriage or emergency termination) and the date she filed with SSS.
- Every working day in the period becomes a Maternity leave day on her attendance, whether or not its cutoff exists yet; her rest days and holidays stay as they are.
- An entry already on one of those days is replaced.
- A period over a cutoff past Open is refused, and so is one over another period.
- Maternity leave days pay ₱0 (her pay comes from the maternity benefit advance) and aren't absences, so a regular holiday after the period is still paid.
- A regular holiday inside the period isn't paid on the payslip unless she works it: her full pay for the period counts it, and maternity pay pays that (Super Admin, 2026-11-24, so it isn't paid twice).
- They make no day request: recording the period is the approver's decision.
- They can't be picked, changed or cleared on the sheet, by the import or by the terminal while the period stands.
- The payslip shows their days at ₱0 on its own Maternity leave line.
- Contributions continue during the leave, on at least the usual monthly salary (PAY-4).
- The employee page shows each period with "Advance due by <filed + 30 days>", and the Leave table shows the year's Maternity leave days.
- A period can't be changed: a wrong one is archived, which archives its days, and entered again.

### Maternity pay

- **Maternity pay**: once the SSS notice comes, Payroll Approve enters the SSS maternity benefit under the period and picks an open cutoff.
- The page shows her **full pay** for the period (her daily rate on each working day in it, plus each regular holiday in it, on a rest day too, each at that day's rate; a special non-working day isn't paid) and the **salary differential** (full pay less the benefit, never below ₱0).
- Confirming adds two adjustments to that cutoff (PAY-20), each with a reason naming the period: the **maternity benefit advance** (the benefit) and the salary differential (none when it's ₱0).
- Both are untaxed and outside the contribution base; that month's employee share can come out of them (PAY-4). Whether the differential is taxed is an open question (open-questions.md, C1).
- The salary differential counts in basic pay for the 13th month (PAY-8; Super Admin, 2026-12-15, from DOLE's handbook). The advance doesn't: SSS pays it.
- On fixed pay, her maternity leave days that aren't rest days come off the cutoff's fixed days; the salary differential is unchanged (PAY-28).
- She's paid in one go, within 30 days of filing.
- The period then records the benefit and the cutoff, and can't change or be archived.
- The two adjustments can't be removed either, so that cutoff can't be removed while Open; a mistake is corrected with another adjustment.
- That correction isn't linked to the period, so it doesn't change basic pay: a corrected differential's 13th month is checked by hand (a known limit).

## PAY-28: Fixed pay

**Status:** Settled (Super Admin, 2026-12-16; fixed-pay spec). Built: the switch on the employee page (fixed-pay ticket 01), a full cutoff's pay (ticket 02), and partial cutoffs, maternity leave and the leave payout (ticket 04).

- **Fixed pay** pays a regular their daily rate × 13 days on every cutoff, a 26-day month, whatever they attend. Every other employee is on **daily pay**.
- Only managerial staff and field personnel go on it: DOLE exempts only them from overtime, premium, night differential, holiday pay and service incentive leave (Labor Code Art. 82). The 26-day month (312 days a year) covers regular holidays.

### The switch

- An admin with Payroll Edit switches a regular to fixed pay on their employee page, and back to daily pay the same way. Payroll View shows the pay basis without the button.
- Only a regular can be on fixed pay. The button to it shows only for a regular, and the database refuses it for anyone else.
- A switch is a dated row, like a daily rate (PAY-2). The pay basis on a date is the latest switch on or before it; with none, it's daily pay.
- A switch starts on the first day of an Open cutoff, or after the last cutoff ends, so a cutoff is paid one way only and an approved or locked cutoff never changes (ADR 0006). It also starts after every cutoff that's In review, approved or locked, even when an earlier cutoff is still Open. The admin picks the cutoff from a list. A new switch starts after the latest one.
- The confirm step for fixed pay reads "Fixed pay is for managerial staff and field personnel only. They get no overtime, premium, night differential or service incentive leave."
- A switch no approved or locked payslip was paid with can be removed (archived). One that was paid with stays for good. While a cutoff it pays is In review, it can't be removed until that cutoff is sent back to Open.
- Changing a regular to another employment type is refused while any cutoff not yet approved, or any day after the last cutoff, pays them fixed pay: "Switch Juan back to daily pay first."
- Every switch and removal is in the audit log (REC-4).

### The pay

- The pay basis on a cutoff's first day decides how the whole cutoff pays them. A switch on a later cutoff leaves earlier cutoffs on daily pay.
- A full cutoff pays **fixed days**: 13 × the daily rate on the period start, however many working days the cutoff has.
- The **fixed day count** on a cutoff they weren't employed for all of is each day employed (from the hire date, up to the separation date) that isn't a rest day, at most 13. Employed on every day that isn't a rest day, it's 13. So a new hire's first cutoff counts from the hire date, and a leaver's final cutoff (PAY-26) up to the separation date.
- Maternity leave days that aren't rest days come off the fixed day count, never below 0, so fixed pay and the salary differential (PAY-27) never pay the same day twice. A known gap: the differential's full pay leaves out special non-working days, so a special non-working day inside maternity leave is paid by neither.
- Other statutory leave (paternity, solo parent, Confidential leave, special leave for women, the maternity leave allocation) needs no entry: absences are paid anyway. Fixed pay uses up no leave balance, and gets no unused service incentive leave on December's second cutoff or at final pay (PAY-9).
- Absences and holidays don't lower it, and holidays add nothing. No late or undertime is deducted. No overtime, premium or night differential is added.
- They aren't **expected to attend**. The cutoff never asks for their attendance: attendance kept for them isn't checked, its waiting requests don't hold up review, and it never blocks approval.
- Fixed days are basic pay for the 13th month (PAY-8) and pay for contributions and withholding tax (PAY-4, PAY-14). A full year on fixed pay gives one month's fixed pay: daily rate × 26. A year split between daily pay and fixed pay adds each cutoff's saved basic pay.
- On fixed pay on December 16, the 13th month owed by December 24 estimates December 16–31 as the fixed day count for those dates × the daily rate on December 1–15: 13 for a full half, fewer for a leaver or maternity leave. Until it's paid, the 13th month tab and payslip call them fixed days.
- Bale (days × daily rate), contributions, withholding tax, government loans, adjustments / others, the minimum wage check (on the daily rate), the wage differential and final pay work as for any regular.
- A wage differential pays the fixed day count from the new minimum's start: each day employed from then that isn't a rest day, less maternity leave days, at most 13.
- The payslip, payroll register and their PDFs show one line, "Fixed days: 13", with its amount, in place of the attendance lines (PAY-12). The register's paid days show the 13.
- Payslips save the pay basis and fixed days from v24. Older ones read back as daily pay, unchanged (ADR 0006).

