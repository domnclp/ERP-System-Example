# Open questions (for agents)

Short form of [open-questions.md](open-questions.md) (for people). Change both in the same edit; same IDs and refs (A1…D1). Full requirement: the topic file for the ID prefix. [Index](../REQUIREMENTS.md).

Status: **Open** = unanswered. **Confirm** = built as "Today" says, awaiting confirmation. **Deferred** = decide later.

## Accountant and law adviser

| Ref | ID | Question | Today / context | Status |
|---|---|---|---|---|
| A1 | PAY-4 | Seeded contribution tables match the official circulars? | Sources differ on the SSS EC threshold | Confirm |
| A2 | PAY-4, PAY-20 | Do taxable adjustments (trip allowance, back pay for an unpaid holiday) count toward the SSS base? | Built yes: every Taxable adjustment, other benefits out (Super Admin 2026-11-27). Found 2026-11-26 | Open |
| A3 | PAY-27 | Maternity leave: contributions on usual monthly salary, her share deducted, employer share paid? | Yes (PAY-4): on at least daily rate × 26, shares out of pay and maternity pay, the rest paid by employer, Super Admin 2026-11-27. PhilHealth FAQ on PC 2020-0005: employer keeps paying. DOLE DA 01 s. 2019: employee shares come out of full pay in the salary differential. Found 2026-11-24 | Open |
| A4 | PAY-4 | SSS and Pag-IBIG on pay less late and undertime? | On gross, so late never changes the bracket. Found 2026-11-20 | Open |
| A5 | PAY-4 | Full month of PhilHealth for a first-half leaver? | Full month on monthly basic salary. Found 2026-11-24 | Open |
| A6 | PAY-4 | Leaver's whole remaining government loan balance taken from final pay? | Building: final pay takes that month's payment only; agency bills the rest. Super Admin 2026-11-27 | Open |
| B1 | PAY-14 | Minimum wage earner exemption correct? Needed before go-live | As PAY-14 | Confirm |
| B2 | PAY-14 | MWE's other taxable pay: bracket from full pay instead? | Semi-monthly table on that pay alone. RR 11-2018 Sec. 2.78.1(B)(13) silent; both give ₱0 today. Stays until answered (2026-11-26) | Confirm |
| B3 | PAY-21 | Bookkeeper: MWE 2316 choices: (1) minimum wage box net of contributions, (2) rest-day premium exempt, with holiday pay, (3) part-year MWE ticked as MWE | RR 11-2018 silent. Found 2026-11-22 | Confirm |
| B4 | PAY-8 | January 13th-month shortfall: earned year on the register, paid year for tax and 2316? | Settled by Super Admin 2026-11-26 | Confirm |
| C1 | PAY-27 | Maternity salary differential taxed? In the 13th month? | Untaxed, outside 13th month. DOLE DA 01 s. 2019: taxable and basic salary; DOLE Nov 2019: tax-exempt. Found 2026-11-24 | Open |
| C2 | PAY-27 | SSS maternity benefit advance untaxed and outside SSS, PhilHealth, Pag-IBIG base? | Found 2026-11-24 | Open |
| C3 | PAY-27 | RA 11210 Sec. 6 allocation (up to 7 days): who pays, father's employer or SSS via the mother's benefit? Does the differential reach those days? | Recorded at ₱0. Found 2026-11-24 | Open |
| D1 | PAY-13 | Late rate on premium days correct? | Day's rate less unworked pay; from DOLE holiday pay rules, no written DOLE rule | Confirm |
| E1 | INV-10 | Stockroom stock is BIR inventory? Then a December full count for the annual inventory list (RR V-1, RMC 57-2015, RMC 8-2023) | No year-end count; daily Materials counts, monthly Office count | Open |

A2–A6: send in one list (agreed 2026-11-27); background in [02-contributions-and-loans.md](../../.scratch/payroll-compliance/02-contributions-and-loans.md). C1–C3: compliance plan item 5.

## Everything else

| ID | Question | Ask |
|---|---|---|
| PAY-9 | Rename annual leave to service incentive leave? Require 12 months of service before the first 5 days (today: from hire month)? Found 2026-11-24 | HR |
| PAY-15 | Past Excel payroll sample, names removed | Super Admin |
| PAY-22 | One sample upload file per agency portal, to confirm the files built from published templates | Agencies |
| PAY-10 | Bank payout upload format; keep account numbers? | Bank, Super Admin |
| SYS-10 | Which admins do what day to day | Admins |
| ATT-2 | Does SpeedFace-V3L (Lite) send ADMS over HTTPS? Datasheet lists ADMS and LAN, not HTTPS | Device, supplier |
| ACC-9 | Second Super Admin | Super Admin |
| ACC-12 | Maximum session length | Super Admin |
| ACC-14 | Cloudflare Access or Vercel Firewall in front of the site | Super Admin |
| DES-3 | Logo file | Super Admin |

## Deferred

- REC-3: sensitive-field protection.
- REC-4: audit log scope.
- ACC-11: idle sign-out (needs Supabase Pro).

## Answered

- PAY-4, leaver paid on the first cutoff only (found 2026-11-20): built 2026-11-24 as the Contributions only payslip on the second cutoff, saving employer share and EC (compliance plan item 6). Final pay on the first cutoff works out the month there.
- INV-2, what inventory tracks: built 2026-11-27 as a movement ledger (INV-2 to INV-15).

## Known risks (accepted)

- **ATT-7** (accepted 2026-11-25, before the handbook was checked; compliance plan item 7): 07:30–17:00, 1-hour lunch = 8.5 hours; system pays 8, treating two 15-minute breaks as not worked. DOLE Handbook on Workers' Statutory Monetary Benefits (2024, compensable working hours): 5–20 minute breaks are compensable. Risk: 30 unpaid overtime minutes per Present day. Fix: 8-hour schedule with breaks inside, or pay the 30 minutes.
- **INV-10** (accepted 2026-11-27): counts are blind on the count screen only; Inventory View can read the balance on the stock card. One Inventory Manager, so the 2% approval rule (INV-11) is the real check. Fix: surprise counts by someone else.
