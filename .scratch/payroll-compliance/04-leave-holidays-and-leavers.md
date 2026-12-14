# 4. Leave, holidays and leavers

| | |
|---|---|
| Priority | Medium: each case is rare, but a DOLE complaint over a missing certificate or unpaid separation pay is easy to lose |
| Size | Small to medium: a certificate PDF, a consent record, two pay calculators, one holiday rate |
| Depends on | Nothing. 4.4 shares the maternity questions with item 2 |
| Status | Needs grilling: `/grill-with-docs .scratch/payroll-compliance/04-leave-holidays-and-leavers.md` |

From [research.md](research.md) 2.4 and 2.6 and `payroll-check.md` (removed; in git at `1605e27`) sections 1, 7 and 8.

**Settled, don't reopen** (Super Admin, 2026-11-26): the 30-minute overtime cut-off stays (PAY-11); the 2027 holidays are entered on the Holidays page before 2027 starts.

**Works today** (checked 2026-11-26): regular and special holiday rates, the absent-before rule, rest days, overtime and night differential (Art. 86-94), final pay with unused leave and the prorated 13th month, a warning past 30 days (LA 06-2020), and paternity, solo parent, Confidential leave, special leave for women and maternity leave (PAY-27).

## 4.1 Certificate of employment

**Rule.** Give a certificate of employment within 3 days of the employee's request, whether they still work here or have left (LA 06-2020, unverified: dole.gov.ph 403; Platon Martinez summary, secondary). It states the dates of employment and the type of work. It shouldn't state the reason for leaving unless the employee asks.

**Today.** Not built. The employee page has the hire date, separation date and job designation.

**Example.** Lito resigns on 2027-05-31 and asks for a certificate on June 3 for a new job. Someone types it in Word, and nothing records the request date.

**Fix (proposed).** A "Certificate of employment" PDF from the employee page: name, job designation, department, hire date, separation date (or "to date"), company letterhead and a signature line. Optional: record the request date so the page shows "Due by <request + 3 days>". Who may print it: Employees View, or a narrower permission.

**Files.** `src/lib/pdf/` (a new document, reusing `ReportHeader`), the employee page under `src/app/(app)/employees/[id]/`, a Help page entry, REC requirements.

## 4.2 Written consent for deductions and cash advances

**Rule.** A deduction from wages needs the employee's written authorization, unless the law requires it (contributions, tax) (Art. 113; Omnibus Rules Book III Rule VIII Sec. 13, unverified). A deduction without it can be claimed back at DOLE.

**Today.** Cash advances (bale) are requested and approved in the system (`20261112033609_cash_advance_requests.sql`), and deductions are adjustments with a reason. Neither keeps the employee's consent.

**Example.** An employee says at DOLE that a ₱2,000 deduction was never agreed to. The company has the system record that an admin entered it, but nothing signed by the employee.

**Fix options.**

- A. A "Consent signed" tick with the date on each cash advance and deduction adjustment, the paper kept on file.
- B. Upload a scan of the signed form (needs file storage; the maintenance module already stores files).
- C. A printable consent form per cash advance from the system, signed on paper, plus A.

Recommended: C, since the form then always says the right amount and dates.

## 4.3 Separation and retirement pay

**Rule.**

- **Separation pay** for authorized causes: 1 month's pay per year of service for redundancy or labor-saving devices; half a month per year (at least 1 month) for retrenchment, closure not due to serious losses, or disease; a fraction of 6 months or more counts as a whole year (Labor Code Art. 298-299, unverified).
- **Retirement pay**: at 60 to 65 with at least 5 years of service, at least half a month's salary per year, which is 15 days + 1/12 of the 13th month + 5 days of SIL = 22.5 days (RA 7641, unverified). Exempt employers have 10 or fewer workers; this company has about 120.
- **Tax**: separation pay for a cause beyond the employee's control is tax-exempt, and so is qualifying retirement pay (NIRC Sec. 32(B)(6), unverified).

**Today.** Final pay shows a reminder for "Laid off" and "Retired": "separation pay may be due. Enter it as an adjustment" (`src/lib/payslip.ts:151-154`). The amount is worked out by hand and entered as an untaxed adjustment.

**Example.** Rosa retires at 60 after 12 years at ₱700 a day: 22.5 × ₱700 × 12 = ₱189,000, tax-exempt if the retirement qualifies. By hand, the 22.5-day rule and the rounding of years are easy to get wrong.

**Fix (proposed).** A calculator on the final pay step: pick the cause, it shows years of service (rounded as the law says), the rate used and the amount, and adds it as an untaxed **separation** or **retirement** adjustment kind. The 2316 puts it in its exempt box.

## 4.4 Maternity: who pays the allocation days, and is the differential taxed

**Already open** (open-questions.md, Statutory leave):

- RA 11210 Sec. 6 lets the mother give up to 7 days to the father or a caregiver, but doesn't say who pays them. Today they pay ₱0.
- Is the salary differential taxed, and does it count toward the 13th month? Today it's untaxed and outside the 13th month.

For the accountant. Contributions during maternity leave are in item 2.

## 4.5 Late rate on premium days

**Already open** (open-questions.md, PAY-13): late on a rest day or holiday is priced at that day's rate less what it pays unworked. DOLE has no written rule for this. For the accountant.

## 4.6 Service incentive leave before 12 months

**Already open** (open-questions.md, PAY-9): leave starts from the hire month, more generous than Art. 95's 12 months of service. Unused days are paid as cash and treated as vacation leave for the de minimis (item 1.2). Should annual leave be renamed service incentive leave and follow the 12 months? With HR.

## 4.7 Two regular holidays on one date

**Rule.** When two regular holidays fall on the same date: 200% unworked, 300% worked, 390% worked on a rest day (DOLE Handbook on Workers' Statutory Monetary Benefits, unverified).

**Today.** Not built. None in 2026; check 2027 when the holidays are entered.

**Fix (proposed).** Only if 2027 has one: allow two regular holidays on one date on the Holidays page, and add the double rates to `src/lib/holiday-pay.ts`. Otherwise leave it and check each year.

## Questions for the grill

1. **Certificate of employment: who prints it, and record the request date?** Recommended: Employees View prints; record the request date so the 3-day deadline shows.
2. **Consent: A, B or C?** Recommended: C (a printed form) plus the tick.
3. **Separation and retirement pay: build the calculator, or keep the reminder?** Recommended: build it for retirement (predictable), keep the reminder for separation causes, which need a lawyer anyway.
4. **Does the company have a retirement plan** better than RA 7641? If yes, the plan's formula applies.
5. **Does the 2027 proclamation have a double holiday?** Check when entering the holidays. Recommended: build 4.7 only if it does.
6. **4.4, 4.5 and 4.6**: take to the accountant and HR together with item 2's questions.

## Docs to update when built

PAY-12, PAY-20, PAY-21, PAY-27, the REC requirements (certificate), open-questions.md, `CONTEXT.md` (certificate of employment, separation pay, retirement pay), the Help pages for final pay and cash advances, `DESIGN.md` (the certificate PDF in design/pdfs).
