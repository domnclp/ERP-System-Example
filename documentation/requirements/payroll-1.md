# Payroll, part 1: PAY-1 to PAY-12

Pay basics, rates, cutoffs, contributions, leave, outputs, overtime and the payslip. PAY-13 to PAY-28 are in [payroll-2.md](payroll-2.md).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below.

## Payroll

| ID | Topic | Status |
|---|---|---|
| PAY-1 | Pay basics | Settled |
| PAY-2 | Daily rates | Settled |
| PAY-3 | Cutoffs | Built |
| PAY-4 | Contributions | Built |
| PAY-5 | DOLE pay rules | Settled |
| PAY-6 | Bale (cash advances) | Built |
| PAY-7 | Drivers’ extras | Built |
| PAY-8 | 13th-month pay | Built |
| PAY-9 | Leave benefit | Built |
| PAY-10 | Exports and outputs | Built |
| PAY-11 | Overtime and night differential | Built |
| PAY-12 | The payslip | Built |

## PAY-1: Pay basics

**Status:** Settled

- Pay is mainly **daily rate** × days worked, plus overtime and the other factors below.
- An employee on **fixed pay** is paid the daily rate × 13 days on every full cutoff instead (PAY-28).

## PAY-2: Daily rates

**Status:** Settled (2026-10-26); built: every saved rate is append-only, editing before use not yet built

- Every **daily rate** is set on the employee, never on a department.
- Every rate has an **effective date**, so past **cutoffs** keep the rate that applied then.
- A new rate starts on the first day of an Open cutoff, or after the last cutoff ends, never in the middle of one, and it can't be below the **minimum wage** (PAY-24).
- An employee's first rate may start on any day of an Open cutoff, so a new hire's rate can start on their hire date; days before it are unpaid since they weren't hired yet (2026-12-09).
- A rate can be edited (amount and effective date) until it's used: until a payslip in an Approved or Locked cutoff was paid with it.
- Once used it never changes; a wrong one is archived and a new one added, so the rate history stays complete.
- Edits before use aren't logged, since nothing was paid from them.
- Seeing rates needs Payroll View; adding, editing or archiving one needs Payroll Edit.
- Adding an employee with Payroll Edit needs their first daily rate and its start date; without it, the rate is added later (Super Admin, 2026-11-13).

## PAY-3: Cutoffs

**Status:** Built: **Create new cutoff** on Payroll, and **Settings › Change dates** with the same fields and rules; delete not built

### Creating a cutoff

- Employees are paid twice a month, usually the 1st to the 15th and the 16th to month end.
- Each **cutoff** is created by hand with a period start, a period end and a pay day.
- A cutoff covers at most 16 days, counting both ends (Labor Code Art. 103), and never overlaps another; a gap since the previous cutoff is warned about but allowed.

### First and second cutoff

- Each cutoff is also marked as its month's **first cutoff** or **second cutoff (month-end)**, with the month: the form fills them in from the dates (the period end's month; first when it starts by the 15th) and they can be changed. Before the period end is picked, the month is the period start's. On Change dates the saved month and mark stay until a date changes; then they follow the new dates (Super Admin, 2026-12-09).
- A month has at most one of each, and its first cutoff ends before its second cutoff starts; the database holds both rules.

### Changing, removing and restoring

- Dates, month and mark can change only while the cutoff is Open; once locked they never change.
- Only an Open cutoff can be removed, and only once its adjustments and cash advances are removed.
- One that never left Open is deleted; one that went to review and came back is archived (REC-1).
- An archived cutoff can be restored from Payroll settings while no other cutoff has its dates or its month and mark.

## PAY-4: Contributions

**Status:** Built; contribution circulars can't be uploaded as PDF, since SSS publishes its table as a scan (CSV instead); preloaded figures checked against the circulars 2026-12-19; contributions after late are Open

### Who pays

- Only regular employees pay SSS, PhilHealth and Pag-IBIG. Contractual and project-based pay has none, and the payslip says "None for contractual" (owner, 2026-12-16; everyone paid them from 2026-11-21). Payslips saved before keep what they took (ADR 0006).
- They're left out of the month's remittance lists and agency files, unless a government loan was taken from their pay.

### Contribution tables

- SSS, PhilHealth and Pag-IBIG come from each agency's **contribution table**: brackets of monthly pay, each with an employee share, an employer share and (SSS only) EC, as a fixed amount or a percent of pay.
- A table starts on a date, so a new circular applies from its own date.

### The split across a month

- An employee's contributions are split across the month, both cutoffs using the tables in force on the month's first day: the **first cutoff** takes Pag-IBIG in full (the table's fixed ₱200) and half of the SSS its own pay would owe for a month; the **second cutoff (month-end)** takes PhilHealth on the **monthly basic salary**, the daily rate on its last day × 313 ÷ 12, PhilHealth's month for a six-day week (owner, 2026-12-14, following PhilHealth's guide to Circular 2018-0001: the fixed basic rate, so absences, late, premium, overtime and wage differentials don't change it). The same month is the maternity usual salary, the 2316's minimum wage per month, the alphalist's factor (313) and the certificate of employment's monthly pay. Payslips saved before 2026-12-14 used × 26 and keep it, and the **SSS true-up** (what the month owes less what the first took), and gives back any Pag-IBIG the month didn't owe.
- The second cutoff's lines show their working.
- The **SSS and Pag-IBIG base** is the pay (gross without unused leave and the 13th month, plus wage differentials and basic corrections) plus every adjustment ticked Taxable, less late and undertime; a taxable deduction lowers it (Super Admin, 2026-11-27, open question A2; late and undertime: owner, 2026-12-14, open question A4, RA 11199 Sec. 8(f)). Unticked adjustments, other benefits and the 13th-month shortfall stay out; bonuses stay out until the SSS branch confirms they count. Payslips saved before 2026-12-14 kept late in the base; a month end worked out later takes the first cutoff's late off the month's base. A first cutoff's taxable adjustments count in the month-end base.
- PhilHealth never changes with adjustments: a month whose only money is adjustments ticked Taxable owes none.
- Contributions still come out of pay less late; other adjustments are added or taken after them.
- A first cutoff with no pay takes nothing and says so, and the second cutoff takes it all.

### A month with maternity leave

- A month with any maternity leave day (a maternity leave period touching that calendar month, PAY-27) takes SSS and Pag-IBIG on the second cutoff on the higher of the month's base and the **usual monthly salary**: the daily rate on that cutoff's last day × 313 ÷ 12 (Super Admin, 2026-11-27, open question A3; PhilHealth FAQ on PC 2020-0005; DOLE Department Advisory 01 s. 2019). When the usual salary is used, the payslip says why.
- PhilHealth is owed even with no pay, on the same salary. The employer share and EC are paid as usual.
- The employee share comes out of pay less late, plus the maternity benefit advance and the salary differential when they're on that payslip. Those two never count in the base. Other adjustments still come after contributions.
- The employer covers the rest and never takes it back later.
- The first cutoff works as in any month, so maternity pay added to a first cutoff leaves the second cutoff nothing to take from. Final pay on a month's first cutoff works like a second cutoff.

### When pay can’t cover contributions

- Contributions come before cash advances and never take net pay below ₱0; what the second cutoff can't take shows under Needs attention as **Contributions not taken**.
- The company remits it and can recover it with a deduction adjustment, except in a month with maternity leave.
- While the cutoff is Open and its last day hasn't passed, its pay is only pay so far. A shortfall then is a note on the payslip, for contributions and government loans alike: no warning, nothing under Needs attention, nothing not taken. It's checked again once the last day passes or the cutoff is sent for review (2026-12-16).

### Second cutoff rules

- Everyone paid on a month's first cutoff is on its second cutoff (2026-11-24): a Separated employee with nothing entered there gets a **Contributions only** payslip, ₱0 gross and nothing taken, that works out the month on the first cutoff's pay and saves the employer share, EC and what wasn't taken.
- It's on the cutoff's payslip list, marked Contributions only, and on the remittance lists, but not in the payroll register or the payout list.
- Someone on maternity leave with no pay and no adjustments on the second cutoff gets one too.
- So an employee paid on a month's first cutoff (unless their final pay there worked out the whole month, PAY-26) can't be archived until that month's second cutoff is approved or locked, also before it exists: "Juan is on September's second cutoff. Archive them after it's approved."
- The second cutoff can't go for review until the month's first cutoff is approved or locked, since it uses that cutoff's payslips; for the same reason, the first can't go back while the second cutoff is past Open.
- Until then the second cutoff's draft shows ₱0 contributions and ₱0 withholding tax, both marked "Waits for" the first cutoff, since tax is on pay less contributions A month with no pay takes nothing.
- The employer share and EC are worked out once, on the second cutoff's payslip, for the whole month; they're saved but not shown on it.

### Table versions

- The tables start with SSS 2025, PhilHealth 2024 and Pag-IBIG 2024 (Payroll › Deductions).
- They match SSS Circular 2024-006, PhilHealth Circular 2020-0005 and Pag-IBIG Circular 460 (checked 2026-12-19; Pag-IBIG's from Grant Thornton's copy). SSS EC is ₱10 for pay below ₱14,750 and ₱30 from ₱14,750 (salary credit ₱15,000). PhilHealth's circular lists rates through 2025 only, so check for new rates each January.
- Payroll Edit can add a version with a start date (typed in, or uploaded as CSV from a template; the withholding table also as the BIR's PDF, and a scanned PDF is refused), or fix one in place until an approved cutoff uses it.
- A contribution table is used by any approved cutoff of a month on or after its start; a used version is locked, and a start date that would put an approved cutoff under it is refused.
- Rows must go up from ₱0 with no gaps or overlaps, only the last open-ended, nothing negative; a failed check names the row.
- The withholding table (PAY-14) works the same way.

### Government loans

- A **government loan** is entered once on the employee's page from the agency's billing: its kind, monthly amount, first month and last month.
- A Pag-IBIG loan can have an optional **application number** from Pag-IBIG's loan approval, at most 20 characters. It prints on the STLRF (PAY-21). The field shows only for Pag-IBIG kinds, and the database refuses one on an SSS loan. The page shows it under the loan's months (2026-12-16).
- The kinds are a fixed list: SSS salary loan, SSS calamity loan, Pag-IBIG multi-purpose loan and Pag-IBIG calamity loan. The agency follows from the kind.
- An employee can have several at once, two of one kind included.
- A last month before the first month, or an amount of ₱0 or less, is refused.
- The page lists active loans first and archived ones apart, each with its months left, counting this month.
- Payroll View sees the loans; Payroll Edit adds, archives and restores them.
- A loan never changes and is never deleted (adr/0003): a changed amount is an archive plus a new loan from that month.
- An employee can have two active loans of one kind in the same months, as real billings do (Super Admin, 2026-11-27).
- When a loan is replaced mid-month, after the first cutoff took from the archived one, the month end takes the new monthly amount less what the first cutoff took of the archived loan, never below ₱0, so the month pays the billed amount once. That take counts once: with several new loans of the kind, each in turn uses what's left of it, up to its own monthly amount (Super Admin, 2026-11-27).
- Each cutoff deducts each loan active in its pay month (not archived, the month between its first and last month) by itself. The first cutoff takes half the monthly amount, rounded down to the centavo, so an odd centavo lands on the month end. The month end takes the rest: all of it when the month has no first-cutoff payslip or the first cutoff took none.
- Government loans come last, after contributions, the bale, tax and adjustments, and take only what net pay can still cover, in the order they were entered. A first-cutoff shortfall moves to the month end. A month-end shortfall shows as not taken and is dropped: not carried, not paid by the company, never an approval blocker. The agency bills it again. At final pay an SSS loan also takes its whole remaining balance, and its shortfall is reported to SSS instead (PAY-26).
- A leaver paid on a cutoff after their final pay takes none: the agency bills them directly.
- While the month end waits for its first cutoff, its loans wait with the contributions.

## PAY-5: DOLE pay rules

**Status:** Settled

- DOLE rules apply: **overtime**, night differential, rest-day and holiday pay.

## PAY-6: Bale (cash advances)

**Status:** Built

- **Bale** (cash advances) can be requested early and is deducted from a later cutoff.
- It's entered in days against the cutoff it comes out of; the employee's page lists every one with its amount.
- Cash advances wait for Payroll Approve.
- A rejected advance stays in Requests and is excluded from deductions.
- Waiting and approved advances are deducted in the draft register.
- **Print consent form** on each advance that isn't rejected opens a one-page PDF the employee signs to agree to the deduction (Art. 113). It shows their name and job designation, the cutoff's dates and pay day, and the days, the daily rate on the cutoff's last day and the amount in figures and in words, priced as the payslip prices it. It needs Payroll View, and printing records nothing.
- Under its decision, the advance shows **Consent signed <date>** or **Consent not signed**. When the signed form comes back, Payroll Edit enters the date it was signed. It can't be in the future, it's set once and never changes, and it can be set after the cutoff locks because it changes no amount. Nothing warns or blocks when it's missing.

## PAY-7: Drivers’ extras

**Status:** Built

- Drivers' extras are entered as adjustments / others (PAY-20) on the cutoff they're paid, with a reason, ticked Taxable when they're taxable (Super Admin, 2026-11-11, replacing the plan for configurable earning types).

## PAY-8: 13th-month pay

**Status:** Built (late and undertime out of basic pay 2026-12-15)

### What counts

- **13th-month pay** (basic pay earned in the year ÷ 12) is calculated automatically, from the payslips saved when each cutoff in the year was approved.
- Basic pay leaves out holiday pay, rest-day and holiday premiums, overtime, unused leave paid out (PAY-9) and adjustments, per DOLE's PD 851 rules.
- Basic pay is what was earned, so late and undertime come out of it (Super Admin, 2026-12-15; DOLE handbook 2024, whose example takes unpaid absences out). They come out at the plain hourly rate on every kind of day, since basic pay counts only a day's 100%: an hour late on a rest day lowers basic pay by one hour's pay, not the 130% the payslip deducts (PAY-13). Payslips save it from v22; older ones keep the basic pay they saved (ADR 0006).
- Fixed days are basic pay (PAY-28).
- Three adjustments are basic pay paid late or taken back, so they count: **unpaid days worked**, **overpaid days** (lowering it) and wage differentials (PAY-20, PAY-24).
- The maternity salary differential counts too, as basic salary (DOLE handbook; Super Admin, 2026-12-15). It stays untaxed. The maternity benefit advance doesn't count (PAY-27).
- Payslips save this basic pay from v18; older ones keep the basic pay they saved (ADR 0006); paid leave days count, paternity, solo parent, Confidential leave, special leave for women and the maternity leave allocation (from v21) included (PAY-27).
- Shown under Payroll › Reports (with Payroll Export, a name opens that employee's own 13th-month payslip), and paid apart from any cutoff with the 13th-month payslips and register (PAY-10).

### Final pay and December

- A separated employee is paid it with final pay (PAY-26): a **13th month** line of the pay year's saved basic pay plus this payslip's, ÷ 12, less any 13th month already paid at an earlier final pay that year.
- December's 13th month (the register and each 13th-month payslip) is the year's 13th month less what final pay paid; when that leaves ₱0, the row shows "Paid at final pay" with the amount paid, left out of the total.
- The year's 2316 figures count it once, as 13th month.

### The 13th-month payment

- **13th-month payment** (Super Admin, 2026-11-26): once December's first cutoff is approved, the 13th month page shows what each employee is owed by December 24: basic pay on approved payslips plus December 16–31 estimated at full attendance (each working day on the schedule that isn't a holiday, up to the last day of work, at the daily rate on December's first cutoff), ÷ 12, rounded half-up, less any 13th month paid at final pay.
- On fixed pay on December 16, the estimate is the fixed day count for December 16–31 at that daily rate: 13 for a full half, fewer for a leaver or maternity leave (PAY-28).
- Once December's second cutoff is approved, nothing is estimated.
- An admin with Payroll Approve uses **Pay 13th month**, which confirms the number of employees and the total, then saves each amount over ₱0 as the year's 13th-month payment, with the date and who saved it. Only the server saves them, with the amounts it works out itself (2026-12-16).
- It's saved once and never changed.
- It waits for every earlier cutoff of the year to be approved, and is refused once the next January's first cutoff is approved, since that cutoff pays the shortfall.
- Once it's paid, December's first cutoff can't go back, and December's second can't go back once the next January's first cutoff is approved: correct them with an adjustment on a later cutoff.
- From December 25 the 13th month tab warns "The 13th month was due December 24. Pay it now."
- It doesn't show once it's paid.

### The January shortfall and leavers

- After December's second cutoff is approved, the register adds the 13th month earned and the **13th-month shortfall** (earned less paid, never below ₱0).
- January's first cutoff adds the shortfall to each payslip by itself, as an adjustment / other with the reason "13th month 2027: what was earned after December 24".
- It's untaxed there and out of contributions, and while last year's December second cutoff isn't approved, January's first cutoff can't be approved.
- An overpayment isn't taken back.
- A leaver whose final cutoff comes after the payment gets the year's 13th month less the payment, never below ₱0.

## PAY-9: Leave benefit

**Status:** Built

### Yearly days

- The **leave benefit** (Super Admin, 2026-11-09): every employee gets **service incentive leave** and **sick leave**, two separate balances a year that start again at the first cutoff of January.
- The yearly days (5 and 5) and a hire-month table (Jan 5, Feb 5, Mar 4, Apr 4, May 3, Jun 3, Jul 3, Aug 2, Sep 2, Oct 1, Nov 1, Dec 1, never more than the yearly days) are on Payroll › Menu › Settings; anyone hired in an earlier year gets the full days, whatever their employment type (Super Admin, 2026-11-21).
- Days start from the hire month, a company benefit more generous than the law's 12 months of service (Super Admin, 2026-12-14). Screens, payslips, Help and the database's refusals all say service incentive leave; the stored values stay (the `leave` status, the `annual` kind, saved payslip keys).
- The days are set for everyone in Payroll settings, with no per-employee allowance (an allowance set before 2026-11-12 still counts).

### Using leave

- Leave is used only on the attendance sheet (Service incentive leave or Sick leave, on working days only: never a rest day, a regular holiday or a special non-working day), each day paid like a day worked; leave past the balance or off a working day is refused, by the database too.
- The employee's page shows both balances in its Leave table, to anyone with Payroll View; the payslip page shows them read-only.

### Paying out unused leave

- The whole remaining service incentive leave balance is paid out at the daily rate, not prorated, on the last cutoff of December (the second cutoff marked December) to everyone still on the payroll, and on a separated employee's final cutoff (PAY-26), from the balance of the year of their last day of work.
- A separated employee's other cutoffs pay none.
- Days already cashed out that year aren't paid again: at an earlier final pay (a rehire, final-pay decision 22), or on December's second cutoff (a leaver whose final cutoff comes after it).
- Sick leave is never paid out.
- Fixed pay gets no payout, and uses up no leave (PAY-28).
- Up to 12 days of the payout a year aren't taxed (BIR de minimis, RR 29-2025; Super Admin, 2026-11-26).
- Days past 12 aren't taxed on their cutoff either: they count toward the year's ₱90,000 with the 13th month and other benefits (PAY-23).
- It's left out of contributions and 13th-month pay.

## PAY-10: Exports and outputs

**Status:** Built; bank upload format Open

### Cutoff and government outputs

- Outputs:
- CSV and PDF exports (payslips, payroll registers), bank or payout files, government remittance reports, and the Certificate of Compensation (BIR 2316).
- Built for each cutoff: every payslip as one PDF, one per page on A6, A4, Letter (8.5 × 11 in) or Long (8.5 × 13 in), or four per A4, Letter or Long sheet with cut lines, a single payslip PDF (A6), the register as PDF (landscape on A4, Letter or Long, in black and grey with the company's full address and contacts, signed by Prepared by and Approved by) and CSV (opens in Excel), and a payout list (CSV) of net pay per employee.
- The government reports download as CSV and PDF: each agency's monthly contribution list, signed by Prepared by and Approved by and carrying the Employer's number with that agency, and BIR 2316 worksheets, one page per employee with a summary page first, to copy onto the official form.

### 13th-month downloads

- 13th-month pay downloads for the year from the 13th month tab of Year-end reports, with the cutoff Export menu's choices less the payout list: the **13th-month payslips** (PDF, in the payslip's look: basic pay by month, blank for a month not counted, then ÷ 12; nothing deducted; signed Prepared by, Approved by and Received by) and the **13th-month register** as PDF (landscape, signed) and CSV: employee no., name, department, status, cutoffs counted, basic pay and 13th-month pay, with a total row.
- Once the 13th month is owed or paid (PAY-8), they show the basic pay counted, the December 16–31 estimate and the amount owed or paid, and after December's second cutoff the 13th month earned and the shortfall.
- They're marked DRAFT until the 13th month is paid or every cutoff of the year, December's month-end one included, is approved; a draft payslip says which months it covers, and what later cutoffs add is paid as an adjustment / others.

### Drafts and access

- Files from a cutoff that isn't approved are marked DRAFT.
- Every download is also on one Reports & Exports page with the reports (Payroll › Menu › Reports & Exports), with the same choices as the Export menu.
- Needs Payroll Export.

### Reports & Exports and the download log

- Reports & Exports is a summary page (2026-12-12, direction A · Stacked rows). A month picker opens on the latest month with an approved cutoff; later months can't be picked. Beside it, one line gives the month's cutoffs' status: "Both cutoffs locked" when both match, else the cutoff that is behind ("Nov 16–30 cutoff open").
- **Export** (the Export menu's choices) first asks which cutoff when the month has two.
- A Monthly remittances | Year-end reports toggle shows four report rows: SSS, PhilHealth, Pag-IBIG and BIR 1601-C for the picked month, or 13th-month pay, BIR 2316, Alphalist and Annex F for its year. Each row's checklist and status are in PAY-21.
- Each monthly row opens its tab of Government remittances, and each year-end row its tab of Year-end reports. The tab holds the full figures, the files and Record.
- **Year-end reports** (2026-12-12, direction A · Tabs) holds 13th-month pay, BIR 2316, the alphalist (BIR 1604-C) and Annex F as tabs for one year, the way Government remittances holds the agencies. A year picker lists the years with an approved cutoff and opens on the latest. An address for a year with none says "No approved payrolls in 2025 yet". Each tab's mark and due line follow its report row (PAY-21). Only the 13th month tab has a button, **Pay 13th month** (PAY-8): the other three are done once their final files are downloaded. Set due dates isn't there, since year-end due dates are fixed. The four old report pages' addresses open their tabs.
- The system logs every report download: the report, the period (the month, or the year), who and when. The SSS, PhilHealth, Pag-IBIG, the year's BIR 2316 and the year's 13th-month files write a row after the Payroll Export check; one employee's own file doesn't. A failed write never blocks the download. Payroll View reads the log; nothing changes or deletes it.
- Without Payroll Export, Export and every download step are hidden.

## PAY-11: Overtime and night differential

**Status:** Built (2026-11-11)

- Fixed pay gets no overtime or night differential (PAY-28).

### Counting overtime

- Overtime is the time a Present day is worked outside the work schedule, including rest day or holiday work, counted to the minute with no rounding (Super Admin, 2026-11-25).
- Early minutes count when the morning time in is earlier than the scheduled start less 30 minutes, from the time in to the start: against a 07:30 start, 07:10 in is no overtime and 06:59 in is 31 minutes.
- Late minutes count when the afternoon time out is at or after the scheduled end plus 30 minutes, from the end to the time out: against a 17:00 end, 17:29 out is no overtime and 17:30 out is 30 minutes (ADR 0010).
- A **next day** time out (ATT-6) counts 24 hours later: 07:30 in and 06:30 out the next day is 810 minutes.
- Overtime is the two added together.
- The cut-offs follow the work schedule.
- On a Present day on a **flexible schedule** (ATT-6) overtime is every minute past time in + 8 hours, with no cut-offs: 06:00 to 17:00 is 180 minutes, 07:00 to 15:00 is none, 07:00 to 15:01 is 1, and 20:00 to 07:00 the next day is 180, all on the next date.
- A field half day has none (Super Admin, 2026-11-25).

### Approval and pay

- An admin with Attendance Approve can approve up to the counted minutes with a reason, also on a day with undertime; the undertime is decided on its own.
- Waiting or rejected overtime pays nothing.
- The approver and time are recorded; a decision can be undone while the cutoff is open.
- Approved overtime pays hours × the **hourly rate** (daily rate on the cutoff's last day ÷ work-day hours, to the centavo) × DOLE's overtime rate for the kind of the calendar day each minute falls on: 30% on top of the day's own rate, so 125% on an ordinary day, 169% on a rest day or special non-working day, 195% on a special day that falls on a rest day, 260% on a regular holiday and 338% on a regular holiday that falls on a rest day (Labor Code Art. 87; Super Admin, 2026-11-11).
- The approved minutes fill the day's overtime from the earliest minute: early minutes, then after the end, then after midnight, so a partly approved overnight day leaves out the minutes after midnight first.
- Minutes after midnight take the next day's rate (Super Admin, 2026-11-25):
- Dec 24 to 06:30 Dec 25 pays the 390 minutes after midnight at 260%.
- This holds on the cutoff's last day too, priced from the next day's kind outside the cutoff.
- Every employee type gets it.

### Night differential

- **Night differential** pays a percent of the hour's own rate for work between 10 PM and 6 AM (Art. 86), so a holiday or overtime hour gets its share of that higher rate.
- The percent is a Payroll setting that starts at 10%, DOLE's floor, and can't be set lower.
- The night hours are the night minutes inside the approved overtime, across midnight for a next-day time out (07:30 to 06:30 is 480 night minutes), each at its own day's overtime rate × the percent (286% for night overtime on a regular holiday).
- An older approved overtime record with no times is priced on its date, with its night hours capped at its approved overtime.
- On a flexible schedule, night minutes inside its first 8 hours from the time in (4 on a half day) are paid too, per calendar date: hourly rate × that date's day rate (100% on an ordinary day, the whole rate on a premium day) × the percent, as the payslip's **regular-hours night differential** (Super Admin, 2026-11-25).
- 18:00 to 02:00 on an ordinary day at ₱645 is 4 h × ₱80.63 × 10% = ₱32.25.
- Night minutes past the 8th hour stay inside approved overtime, so none is paid twice: 20:00 to 07:00 with 180 minutes approved has 360 night minutes in regular hours and 120 in overtime.
- Every employee type gets it.
- Overtime pay and both night differentials are in gross, taxable pay and the contribution base, but not in basic pay or 13th-month pay.

## PAY-12: The payslip

**Status:** Built

### Order of the payslip

- The payslip, in order: daily rate; days worked; half days; service incentive leave days; sick leave days; paternity leave days, solo parent leave days, special leave for women days, Confidential leave days, maternity leave allocation days, and maternity leave days at ₱0 (each only when there are some, PAY-27); holidays; premium (PAY-17); overtime pay, night differential and the regular-hours night differential (flexible schedule, each only when there's some, PAY-11); unused leave paid out (December and final pay only, PAY-9); 13th month (final pay only, PAY-8); **gross pay** = daily rate × (days + half days × 0.5 + service incentive leave + sick leave + paternity leave + solo parent leave + special leave for women + Confidential leave + maternity leave allocation + holidays) + premium + overtime pay + both night differentials + unused leave + 13th month; **bale** (entered in days × daily rate); SSS; PhilHealth; Pag-IBIG; withholding tax (PAY-14); late and undertime; each government loan, named by its kind, with what wasn't taken (PAY-4); **adjustments / others** (amounts paid or deducted with a reason, always shown, ₱0.00 when there are none; Super Admin, 2026-10-31); **net pay** = gross − bale − SSS − PhilHealth − Pag-IBIG − withholding tax − late/undertime − government loans + adjustments / others.
- Holidays and their premiums are paid as PAY-17 sets out.
- On fixed pay one line, "Fixed days: 13" with its amount, replaces days worked through the night differentials (PAY-28).

### Pricing and records

- Each paid day is priced at that day's daily rate, so a raise mid-cutoff is handled; each line is rounded to the centavo and totals add the rounded lines.
- Each payslip also keeps its **earnings parts** (full days, half days, paid leave, holidays, premium, overtime, night differential, regular-hours night differential, unused leave, 13th month, fixed days), which add up exactly to gross pay and are saved with it at approval (Super Admin, 2026-10-31).
- Shown as the payroll register on each cutoff and a payslip per employee, worked out live from attendance.
