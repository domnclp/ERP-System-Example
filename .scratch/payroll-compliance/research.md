# Payroll compliance research: DOLE, BIR, SSS, PhilHealth, Pag-IBIG

Merged on 2026-11-26 from two research files of 2026-11-14 (the DOLE and BIR check and the payroll compliance check) and the check of 2026-11-26 in `payroll-check.md` (removed; in git at `1605e27`). That check has the full rule-by-rule table with code locations. This file keeps the findings still open, and lists the fixed ones with the date they were fixed. The build plan is [plan.md](plan.md).

**This is research, not legal advice.** Anything marked open goes to the accountant or a labor lawyer before the code changes.

How sources are marked:

- **Read**: the primary source was opened and read (on 2026-11-14 or 2026-11-26).
- **Secondary**: a law firm alert, news report or payroll guide, used where the official text couldn't be opened.
- **Unverified**: the primary source couldn't be opened. dole.gov.ph, bwc.dole.gov.ph, officialgazette.gov.ph, privacy.gov.ph and the Senate sites returned 403. Labor Code text comes from chanrobles.com and lawphil.net, which are private copies of the official text.

## 1. Fixed

| Finding (2026-11-14) | Source | Fixed |
|---|---|---|
| Contractual and part-time employees got no contributions, tax, minimum wage floor or leave | WO IVA-23 Sec. 4; RA 11199 Sec. 9; RA 11223; RA 9679 Sec. 6; RR 11-2018 Sec. 2.83.1; Art. 95 | 2026-11-21 (plan item 1) |
| Minimum wage dates wrong in the data | WO IVA-23 Sec. 1-2, 7 (read 2026-11-26: ₱645 for the office's area as Extended Metropolitan Area) | Closed (plan item 2). Only the local seed is wrong. Before a cutoff dated before 2026-10-26, add ₱600 from 2025-10-05 (WO IVA-22) |
| A minimum wage earner's taxable extras weren't taxed | RR 11-2018 Sec. 2.78.1(B)(13) | Plan item 3, with the 2316 boxes 3a and 3b |
| No final pay: no separation date, unused leave, prorated 13th month or 2316 on the last pay day | LA 06-2020; RR 11-2018 Sec. 2.83.1; Rule V Sec. 5 | 2026-11-24 (plan item 4). Late final pay is a warning only |
| A resigned employee lost holiday pay already earned | Art. 94 | 2026-11-24 (plan item 4; PAY-17) |
| Unused service incentive leave not paid to a leaver | Rule V Sec. 5; LA 06-2020 | 2026-11-24 (plan item 4) |
| Statutory leave missing: maternity, paternity, solo parent, VAWC, special leave for women | RA 11210, 8187, 11861, 9262, 9710 | 2026-11-25 (plan item 5; PAY-27) |
| Employer share and EC missing for anyone not on the month's second cutoff | RA 11199 Sec. 19 | 2026-11-24 (plan item 6; the Contributions only payslip) |
| Overtime counted only from one hour past the end; no early starts; no work past midnight | Art. 87; Rule I Sec. 4 | 2026-11-25 (plan item 7). The 30-minute cut-off stays: see 2.5 |
| Night differential only on approved overtime | Art. 86 | 2026-11-26 (plan items 7 and 9: field days pay it in regular hours) |
| A cutoff could cover 31 days and pay up to 31 days later | Art. 103 | 2026-11-25 (plan item 8). The database enforces 16 days |
| Drivers and liaisons measured against the office schedule | Art. 83, 87 | 2026-11-26 (plan item 9) |
| Negative net pay was a warning only | Art. 116 | 2026-11-21. It is an approval blocker (PAY-20, `payslip.ts:510`) |

## 2. Open problems, in five areas

Each area has its own file with the rule and sources, what the code does today, an example, the fix and the questions for the grill. Run `/grill-with-docs` on one file at a time.

| # | Area | File | What's in it |
|---|---|---|---|
| 1 | Tax and the 13th month | [01-tax-and-13th-month.md](01-tax-and-13th-month.md) | The ₱90,000 cap for other benefits, the 12-day de minimis, de minimis ceilings, a minimum wage earner's extras, wage differentials in the 13th month, the Dec 24 reminder |
| 2 | Contributions and loans | [02-contributions-and-loans.md](02-contributions-and-loans.md) | Allowances in the SSS base, contributions during maternity leave, SSS and Pag-IBIG loans, late and the bracket, PhilHealth for a leaver |
| 3 | Government reports and deadlines | [03-government-reports-and-deadlines.md](03-government-reports-and-deadlines.md) | BIR 1601-C, 1604-C with the alphalist and Annex F, substituted filing, agency upload files, due dates, taxpayer size |
| 4 | Leave, holidays and leavers | [04-leave-holidays-and-leavers.md](04-leave-holidays-and-leavers.md) | Certificate of employment, consent for deductions, separation and retirement pay, maternity open questions, late on premium days, SIL before 12 months, double holidays |
| 5 | Security and privacy | [05-security-and-privacy.md](05-security-and-privacy.md) | Approval trusting its amounts, paying yourself, the change log and the minimum wage guard, the terminal key, Data Privacy Act duties |

## 3. Settled 2026-11-26

Decided by the Super Admin.

| Problem | Decision |
|---|---|
| No opening figures for a mid-year start | Go-live is 2027-01-01, so none are needed |
| Overtime under 30 minutes isn't counted (Rule I Sec. 4; PAY-11) | Keep the cut-off. Overtime here is nearly always over an hour |
| PhilHealth on daily rate × 26 has no PhilHealth rule behind it (PAY-4) | Keep × 26. A month here is 26 working days or more |
| 2027 holidays not loaded (Proclamation No. 1427) | Entered on the Holidays page before 2027 starts |
| Attendance View and Payroll View can read government IDs, home address and birth date (`20261125081627_attendance_module.sql:65-68`) | Accepted: only 3 or 4 people will hold these permissions |

## 4. Still unverified

- **DOLE texts**: LA 06-2020, the 2026 holiday pay advisories, the PD 851 guidelines and the handbook (dole.gov.ph 403).
- **Statutes on the Senate sites**: RA 11199, 11210, 8187, 11861, 9262, 9710, 7641, 9679, 11223, 11976 (403).
- **Agency texts that were images or not found**: SSS Circular 2024-006 (an image), any 2026 PhilHealth premium advisory, HDMF Circular 460, RR 11-2018 Annex E.
- **Deadlines**: 1601-C and 1604-C from BIR calendars; PhilHealth and Pag-IBIG remittance windows.
- **NPC** circulars and registration thresholds (privacy.gov.ph 403).
- **Proclamation No. 1427** (2027 holidays), from news only.

## 5. Sources

Official, read:

- WO IVA-23, https://nwpc.dole.gov.ph/wp-content/uploads/2026/10/Wage-Order-No.-IVA-CALABARZON-23.pdf
- RR 11-2018, https://bir-cdn.bir.gov.ph/local/pdf/RR%20No.%2011-2018.pdf
- RR 29-2025 digest, https://bir-cdn.bir.gov.ph/BIR/pdf/RR%20No.%2029-2025%20digest%20FINAL.pdf
- SSS Circular 2024-006, https://www.sss.gov.ph/wp-content/uploads/2024/12/CI-2024-006-Publication.pdf (a scan)
- SSS Pay Contributions, https://www.sss.gov.ph/pay-contribution/
- SSS maternity benefit, https://www.sss.gov.ph/maternity-benefit/
- PhilHealth Advisory 2025-0002, https://www.philhealth.gov.ph/advisories/2025/PA2025-0002.pdf
- DBM Circular Letter 2024-2 (Pag-IBIG ₱10,000), https://www.dbm.gov.ph/wp-content/uploads/Issuances/2024/Circular-Letter/CIRCULAR-LETTER-NO-2024-2-DATED-FEBRUARY-01-2024.pdf
- Proclamation No. 1006 s. 2025, https://lawphil.net/executive/proc/proc2025/proc_1006_2025.html (lawphil copy)
- Labor Code and Omnibus Rules, https://chanrobles.com/legal4labor3.htm and https://chanrobles.com/implementingrulesofthelaborcode3.html (private copies)

Secondary:

- PwC Tax Alert No. 2 (2026), RR 29-2025, https://www.pwc.com/ph/en/tax/tax-publications/tax-alerts/2026/tax-alert-02.html
- KPMG, special InTax January 2026, https://kpmg.com/ph/en/insights/2026/01/special-intax-january-2026-issue-2-volume-10.html
- Daily Tribune, Calabarzon wage rates, https://tribune.net.ph/2026/10/26/new-calabarzon-wage-rates-take-effect
- SunStar, Eid'l Adha 2026 (Proclamation 1264), https://www.sunstar.com.ph/manila/may-27-2026-declared-a-holiday-for-eidl-adha
- Inquirer, 2027 holidays (Proclamation 1427), https://newsinfo.inquirer.net/2303491/list-holidays-special-non-working-days-for-2027
- Platon Martinez, LA 06-2020 on final pay and the certificate of employment, https://platonmartinez.com/articles/dole-labor-advisory-no-06-series-of-2020-guidelines-on-the-payment-of-final-pay-and-issuance-of-certificate-of-employment
