# Open questions (for agents)

Short form of [open-questions.md](open-questions.md) (for people). Change both in the same edit; same IDs and refs (A1…D1). Full requirement: the topic file for the ID prefix. [Index](../REQUIREMENTS.md).

Status: **Open** = unanswered. **Confirm** = built as "Today" says, awaiting confirmation. **Deferred** = decide later. **Decided** = answered, not built yet.

## Accountant and law adviser

| Ref | ID | Question | Today / context | Status |
|---|---|---|---|---|
| A1 | PAY-4 | Seeded contribution tables match the official circulars? | Yes: SSS Circular 2024-006, PhilHealth Circular 2020-0005, Pag-IBIG Circular 460 (Grant Thornton's copy). EC ₱30 from ₱14,750 pay (MSC ₱15,000), as built. Check for new 2027 rates in January 2027 | Settled 2026-12-19 |
| A2 | PAY-4, PAY-20 | Do taxable adjustments (trip allowance, back pay for an unpaid holiday) count toward the SSS base? | Built yes: every Taxable adjustment, other benefits out (Super Admin 2026-11-27). Found 2026-11-26 | Open |
| A3 | PAY-27 | Maternity leave: contributions on usual monthly salary, her share deducted, employer share paid? | Yes (PAY-4): on at least daily rate × 313 ÷ 12 (× 26 before 2026-12-14), shares out of pay and maternity pay, the rest paid by employer, Super Admin 2026-11-27. PhilHealth FAQ on PC 2020-0005: employer keeps paying. DOLE DA 01 s. 2019: employee shares come out of full pay in the salary differential. Found 2026-11-24 | Open |
| A5 | PAY-4 | Full month of PhilHealth for a first-half leaver? | Full month on monthly basic salary. Found 2026-11-24 | Open |
| B1 | PAY-14 | Minimum wage earner exemption correct? | Yes, as PAY-14 (Super Admin) | Settled 2026-12-19 |
| B2 | PAY-14 | MWE's other taxable pay: bracket from full pay instead? | Semi-monthly table on that pay alone. RR 11-2018 Sec. 2.78.1(B)(13) silent; both give ₱0 today. Stays until answered (2026-11-26) | Confirm |
| B3 | PAY-21 | Bookkeeper: MWE 2316 choices: (1) minimum wage box net of contributions, (2) rest-day premium exempt, with holiday pay, (3) part-year MWE ticked as MWE | RR 11-2018 silent. Found 2026-11-22 | Confirm |
| B4 | PAY-8 | January 13th-month shortfall: earned year on the register, paid year for tax and 2316? | Settled by Super Admin 2026-11-26 | Confirm |
| C1 | PAY-27 | Maternity salary differential taxed? | Untaxed. In the 13th month as basic salary (Super Admin 2026-12-15, DOLE handbook; built). DOLE DA 01 s. 2019: taxable and basic salary; DOLE Nov 2019: tax-exempt. Found 2026-11-24 | Open |
| C2 | PAY-27 | SSS maternity benefit advance untaxed and outside SSS, PhilHealth, Pag-IBIG base? | Found 2026-11-24 | Open |
| C3 | PAY-27 | RA 11210 Sec. 6 allocation (up to 7 days): does SSS pay any back? Does the differential reach those days? | Built: paid at the daily rate by their employer (Super Admin 2026-12-15; IRR Rule VIII: leave with pay). Found 2026-11-24 | Confirm |
| D1 | PAY-13 | Late rate on premium days correct? | Day's rate less unworked pay; from DOLE holiday pay rules. No rule on late in Omnibus Rules Book III (checked 2026-12-19; handbook not checked). Stays as built (Super Admin) | Settled 2026-12-19 |
| E1 | INV-10 | Stockroom stock is BIR inventory? Then a December full count for the annual inventory list (RR V-1, RMC 57-2015, RMC 8-2023) | Yes, both stockrooms, valued at the moving weighted average; Year-end count and list built (INV-10, INV-20, ADR 0008) | Settled 2026-12-06 |
| F1 | PAY-26 | RA 7641 retirement pay tax-exempt (NIRC Sec. 32(B)(6), unverified)? Which 2316 box? | Built as planned 2026-12-14 (leave-and-leavers ticket 02): `retirement_pay` adjustment kind, untaxed, outside 13th month and contributions, 2316 item 37. No company retirement plan. Change the kind's tax if the answer differs | Open |
| F2 | PAY-21 | Micro or small taxpayer under EOPT (RA 11976)? | Sets the late surcharge (10% vs 25%) and interest; no code change. Found 2026-12-11 | Open |
| F3 | PAY-21 | 1601-C filed on eBIRForms or eFPS? | Deadlines differ. Found 2026-12-11 | Open |

Help › Payroll › Questions for the accountant (`src/app/(app)/help/payroll/questions-for-the-accountant/`) mirrors the open A to D and F questions and PAY-22: change it when one is added or answered.

A2–A6: send in one list (agreed 2026-11-27); background in `.scratch/payroll-compliance/02-contributions-and-loans.md` (removed; in git at `85178ed`). C1–C3: compliance plan item 5.

## Everything else

| ID | Question | Ask |
|---|---|---|
| PAY-16 | Two regular holidays on one date this year? Check yearly when entering holidays; if yes, build first (one holiday per date today; 200/300/390%, DOLE handbook, unverified). 2027: none (Proclamation 1427; Eid dates separate). Found 2026-12-14 | Super Admin |
| PAY-22 | One sample upload file per agency portal, to confirm the files built from published templates | Agencies |
| PAY-10 | Bank payout upload format; keep account numbers? | Bank, Super Admin |
| SYS-10 | Which admins do what day to day | Admins |
| ATT-2 | Does SpeedFace-V3L (Lite) send ADMS over HTTPS? Datasheet lists ADMS and LAN, not HTTPS | Device, supplier |
| DES-3 | Logo file | Super Admin |

## Deferred

- INV-5: an item's suppliers on its item page; Receipts has their details.
- INV-15: inventory downloads and a month-end stock value per item; also INV-4 unit conversion, INV-18, INV-19. Ask the bookkeeper and Procurement Head end of January 2027.

## Answered

- PAY-15, past Excel payroll sample: dropped by the Super Admin 2026-12-19. No check against Excel and no dry run beside it.
- A6, PAY-4, leaver's whole loan balance at final pay (raised 2026-11-27): yes for SSS loans, Super Admin 2026-12-14 (SSS Circular 2025-004). Built 2026-12-14: remaining months × monthly amount as far as net pay covers; the rest listed to report to SSS by the end of the next month. Pag-IBIG stays at one month.
- A4, PAY-4, SSS and Pag-IBIG on pay less late and undertime (found 2026-11-20): yes, owner 2026-12-14 (RA 11199 Sec. 8(f)). Built 2026-12-14; saved payslips stay on gross. Bonuses stay out of the SSS base until the SSS branch confirms.
- PAY-4, leaver paid on the first cutoff only (found 2026-11-20): built 2026-11-24 as the Contributions only payslip on the second cutoff, saving employer share and EC (compliance plan item 6). Final pay on the first cutoff works out the month there.
- PAY-9, rename annual leave (2026-12-14): Built. Service incentive leave everywhere; rules unchanged (from hire month, company benefit). Built 2026-12-14 (compliance plan item 4).
- INV-2, what inventory tracks: built 2026-11-27 as a movement ledger (INV-2 to INV-15).

## Known risks (accepted)

- **ATT-7** (accepted 2026-11-25, before the handbook was checked; compliance plan item 7; kept 2026-12-15 after the rule was checked: Labor Code Art. 84, Omnibus Rules Book III, Rule I, Sec. 7): 07:30–17:00, 1-hour lunch = 8.5 hours; system pays 8, treating two 15-minute breaks as not worked. DOLE Handbook on Workers' Statutory Monetary Benefits (2024, compensable working hours): 5–20 minute breaks are compensable. Risk: 30 unpaid overtime minutes per Present day. Fix: 8-hour schedule with breaks inside, or pay the 30 minutes.
- **PAY-24** (accepted 2026-12-16, reversing 2026-11-21): contractual and project-based employees pay no SSS, PhilHealth, Pag-IBIG or withholding tax, and their rate may be below the minimum wage. SSS, PhilHealth and Pag-IBIG laws and Wage Order IV-A-23 Sec. 4 cover every employee whatever the type. Risk: missed contributions, tax and wage differences with penalties. Fix: law adviser decides if they're employees; if so, make the type a label only again.
- **INV-10** (accepted 2026-11-27): counts are blind on the count screen only; Inventory View can read the balance on the stock card. One Inventory Manager, so the 2% approval rule (INV-11) is the real check. Fix: surprise counts by someone else.
