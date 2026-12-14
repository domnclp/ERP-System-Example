# Open questions

This page collects every question about the system that still needs an answer, and every risk that has been knowingly accepted. It is written for people. Agents read the shorter [open-questions-for-agents.md](open-questions-for-agents.md). When you change one file, change the other in the same edit.

The code in front of each question (for example **PAY-4**) is its requirement ID. The full requirement is in the topic file for that prefix. Terms are defined in [CONTEXT.md](../CONTEXT.md). [Back to the requirements index](../REQUIREMENTS.md).

## At a glance

| Section | Who answers | Items |
|---|---|---|
| [Questions for the tax accountant](#questions-for-the-tax-accountant) | Tax accountant, with the bookkeeper and law adviser | 14 |
| [Other open questions](#other-open-questions) | Super Admin, HR, and outside parties | 10 |
| [Deferred decisions](#deferred-decisions) | Super Admin, at a later date | 3 |
| [Recently answered](#recently-answered) | No answer needed | 2 |
| [Known risks](#known-risks) | Accepted by the Super Admin | 2 |

## What the statuses mean

| Status | Meaning |
|---|---|
| **Open** | Nobody has answered yet. |
| **To confirm** | The system already works a certain way. We need you to confirm that it is correct. |
| **Deferred** | We agreed to decide this later. |
| **Built** | The question is answered and the system already follows the answer. |
| **Accepted risk** | We know about the problem and have chosen to live with it for now. |

## Questions for the tax accountant

Each question comes with a short background, so you can answer it without opening the system. "Today" describes what the system currently does.

### A. Contributions (SSS, PhilHealth and Pag-IBIG)

We agreed on 2026-11-27 to send questions A2 to A6 together in one list. Their background is in [02-contributions-and-loans.md](../../.scratch/payroll-compliance/02-contributions-and-loans.md).

| No. | ID | Question for you | Status |
|---|---|---|---|
| A1 | PAY-4 | Do the contribution tables loaded in the system match the official SSS, PhilHealth and Pag-IBIG circulars? | To confirm |
| A2 | PAY-4, PAY-20 | Should taxable adjustments count toward the SSS contribution base? | Open |
| A3 | PAY-27 | How should contributions be handled while an employee is on maternity leave? | Open |
| A4 | PAY-4 | Should SSS and Pag-IBIG be based on the month's pay after late and undertime are taken out? | Open |
| A5 | PAY-4 | Is a full month of PhilHealth owed for someone who leaves in the first half of a month? | Open |
| A6 | PAY-4 | Should final pay take a leaver's whole remaining SSS or Pag-IBIG loan balance? | Open |

#### A1. Contribution tables

- **Background:** The system comes with preloaded contribution tables. Our sources disagree on the salary threshold for the SSS Employees' Compensation (EC) amount.
- **What we need:** Please check each table against the official circular, and tell us which EC threshold is correct.

#### A2. Taxable adjustments and the SSS base

- **Background:** An adjustment is an amount added to or deducted from a payslip, with a reason. Examples are a driver's trip allowance, or back pay for a holiday that went unpaid.
- **Today:** Every adjustment ticked Taxable counts, and a taxable deduction lowers the base. Basic corrections and wage differentials always count. Other benefits stay out. Decided by the Super Admin 2026-11-27.
- **Raised:** 2026-11-26.

#### A3. Contributions during maternity leave

- **Question in full:** Should contributions continue on her usual monthly salary, with her share deducted as usual and the employer share paid as usual?
- **What our sources say:** The PhilHealth FAQ on PC 2020-0005 says the employer must keep paying contributions during maternity leave. DOLE Department Advisory 01 s. 2019 takes the employee shares out of full pay when working out the salary differential.
- **Today:** Yes to the question above. Contributions continue on at least her usual monthly salary (daily rate × 26). Her share comes out of her pay and maternity pay. The company pays what they can't cover and never takes it back. Decided by the Super Admin 2026-11-27.
- **Raised:** 2026-11-24.

#### A4. Late and undertime

- **Today:** SSS and Pag-IBIG are based on gross pay. Late and undertime therefore never move an employee into a different bracket.
- **Raised:** 2026-11-20.

#### A5. PhilHealth for a leaver

- **Today:** The system charges a full month of PhilHealth on the employee's monthly basic salary, even when they leave in the first half of the month.
- **Raised:** 2026-11-24.

#### A6. Government loans at final pay

- **Background:** The company deducts SSS and Pag-IBIG loan payments the agencies bill each month (government loans).
- **What we're building:** A leaver's final pay takes only that month's payment. The agency bills the rest to them. Decided by the Super Admin 2026-11-27.
- **What we need:** Can or must the company take the whole remaining balance from final pay instead?
- **Raised:** 2026-11-27.

### B. Withholding tax, the 13th month and BIR 2316

| No. | ID | Question for you | Status |
|---|---|---|---|
| B1 | PAY-14 | Is our minimum wage earner tax exemption correct? We need this answer before go-live. | To confirm |
| B2 | PAY-14 | For a minimum wage earner's other taxable pay, should the tax bracket come from that pay alone, or from their full pay? | To confirm |
| B3 | PAY-21 | Are our three BIR 2316 choices for a minimum wage earner correct? (For the bookkeeper.) | To confirm |
| B4 | PAY-8 | Is it correct to count a January 13th-month shortfall in one year for the 13th month register and in the next year for tax? | To confirm |

#### B1. Minimum wage earner exemption

- **Today:** An employee is a minimum wage earner when their daily rate on the cutoff's last day is at or below the minimum wage in force (for example, ₱645 in the office's area). Their minimum wage pay, holiday pay, premiums, overtime and night differential are tax exempt. Their other taxable pay is still taxed.

#### B2. Tax bracket for a minimum wage earner's other pay

- **Today:** Each cutoff, the semi-monthly tax table is applied to the other taxable pay alone.
- **Why we ask:** RR 11-2018 Sec. 2.78.1(B)(13) does not say which way is correct.
- **Effect:** Both methods give ₱0 tax at today's amounts. The system stays as it is until you answer (Super Admin, 2026-11-26).

#### B3. BIR 2316 for a minimum wage earner

RR 11-2018 does not cover these three points. Found 2026-11-22. Please confirm each one:

1. Is the statutory minimum wage box correctly shown **net of contributions**?
2. Is **rest-day premium** tax exempt, and correctly reported together with holiday pay?
3. Should someone who was a minimum wage earner for **only part of the year** be ticked as a minimum wage earner?

#### B4. 13th-month shortfall paid in January

- **Background:** The shortfall is 13th-month pay that was earned but not yet paid by the December payment. It is paid on the first cutoff of January.
- **Today:** On the 13th month register it counts in the year it was **earned**. For tax and the 2316 it counts in the year it was **paid**.
- **Settled by:** The Super Admin, 2026-11-26, pending your confirmation.

### C. Maternity and other statutory leave

These come from item 5 of the compliance plan. All were found on 2026-11-24.

| No. | ID | Question for you | Status |
|---|---|---|---|
| C1 | PAY-27 | Is the maternity salary differential taxed, and does it count toward the 13th month? | Open |
| C2 | PAY-27 | Is the SSS maternity benefit advance untaxed, and left out of the SSS, PhilHealth and Pag-IBIG base? | Open |
| C3 | PAY-27 | When a mother gives some of her leave days to the father or a caregiver, who pays for those days? | Open |

#### C1. Maternity salary differential

- **Background:** The salary differential is the employee's full pay less the SSS maternity benefit.
- **What our sources say:** They conflict. DOLE Department Advisory 01 s. 2019 says the differential is taxable and part of basic salary for the 13th month. In November 2019, DOLE said it is tax exempt.
- **Today:** It is untaxed and left out of the 13th month.

#### C2. SSS maternity benefit advance

- **Background:** This is the SSS maternity benefit that the employer pays to the employee in advance.

#### C3. Maternity leave days given to the father or a caregiver

- **Background:** RA 11210 Sec. 6 lets the mother give up to 7 days of her leave to the father or a caregiver. It does not say whether the father's employer pays those days, or SSS pays them through the mother's benefit.
- **Follow-up:** Does the salary differential also cover those days?
- **Today:** The days are recorded at ₱0 until this is answered.

### D. Late deductions on premium days

| No. | ID | Question for you | Status |
|---|---|---|---|
| D1 | PAY-13 | Is our late rate on premium days correct? | To confirm |

#### D1. Late rate on premium days

- **Background:** A premium day is a rest day or holiday that pays more than an ordinary day. We worked out this rate from DOLE's holiday pay rules, because DOLE has no written rule for late on these days.
- **Today:** Each hour of late is priced at that day's rate, less what the day pays when not worked:

| Day worked | Rate used for late |
|---|---|
| Ordinary day | 100% |
| Rest day or special non-working day | 130% |
| Special day that falls on a rest day | 150% |
| Regular holiday | 100% |
| Regular holiday that falls on a rest day | 160% |

### E. Stockroom inventory

| No. | ID | Question for you | Status |
|---|---|---|---|
| E1 | INV-10 | Is the stockroom stock BIR inventory? If so, we need a full count every December. | Settled 2026-12-06 |

#### E1. Stockroom stock and BIR

- **Background:** BIR expects a book of inventories (quantity, description, unit and total cost). Some taxpayers must also file an annual inventory list within 30 days after the year ends (RR V-1; RMC 57-2015; soft copy only since RMC 8-2023). These rules come from law-database copies and accounting-firm summaries, because bir.gov.ph couldn't be read.
- **Today:** Anyone with Inventory Create counts the items they pick, when they choose (INV-10). There is no daily count list and no monthly Office count. The Year-end count of each stockroom was built 2026-12-06 (INV-10); the year-end list is still to come.
- **If yes:** We add a year-end full count of both stockrooms and a download of the year-end balances with their cost.
- **Settled by:** The Super Admin, 2026-12-06: yes, both stockrooms. Stock is valued at the moving weighted average. A year-end count and a year-end list come with the first year in the system, 2027 (inventory goes live the first week of January 2027). A saved year-end list locks its year ([ADR 0008](../adr/0008-closed-inventory-year-never-changes.md)). Details are in `.scratch/inventory-improvements/brief.md` until the spec lands.

## Other open questions

### HR and payroll operations

| ID | Question | Who answers | Status |
|---|---|---|---|
| PAY-9 | Should annual leave be renamed **service incentive leave**? Should it also follow the law's rule of 12 months of service before the first 5 days? Today, days start from the hire month. Found 2026-11-24. | HR | Open |
| PAY-15 | Can we get a past Excel payroll (names removed) to check the calculations to the centavo? | Super Admin | Open |
| PAY-22 | What upload format does each government agency require? The files built 2026-12-11 are unconfirmed. PhilHealth's follows the 2017 EPRS advisory: does it still apply, and does EPRS want a header row? SSS and Pag-IBIG get a plain CSV until someone gets the R3 File Generator layout and the eSRS template. | Each agency | Open |
| PAY-10 | What format does the bank require for payout uploads? Should the system keep bank account numbers? | Bank and Super Admin | Open |

### Scope of the system

| ID | Question | Who answers | Status |
|---|---|---|---|
| SYS-10 | Which admin does what from day to day, such as entering attendance, checking payslips and approving payroll? | Each admin | Open |

### Hardware, access and security

| ID | Question | Who answers | Status |
|---|---|---|---|
| ATT-2 | Does the SpeedFace-V3L (Lite) terminal send its data (ADMS) over HTTPS? Its datasheet lists ADMS and a LAN port, but not HTTPS. | Device check or supplier | Open |
| ACC-9 | Who will be the second Super Admin? | Super Admin | Open |
| ACC-12 | Should a session have a maximum length (for example, 12 hours)? | Super Admin | Open |
| ACC-14 | Should Cloudflare Access or Vercel Firewall sit in front of the site, so strangers can't reach the sign-in page? | Super Admin | Open |

### Design

| ID | Question | Who answers | Status |
|---|---|---|---|
| DES-3 | Can we get the real logo file? | Super Admin | Open |

## Deferred decisions

| ID | To be decided | Status |
|---|---|---|
| REC-3 | Extra protection for sensitive employee fields, such as government ID numbers, bank details and rates. | Deferred |
| REC-4 | The audit log: what is logged, who can see it, and how long it is kept. | Deferred |
| ACC-11 | Signing out after 1 hour without activity. This needs the Supabase Pro plan. | Deferred |
| INV-5 | An item screen that shows where the item was bought, with each supplier's address, phone number and contact person. Price history (INV-13) already has the data. | Deferred |

## Recently answered

Kept here for reference. You don't need to answer these.

| ID | Question | Answer | Status |
|---|---|---|---|
| PAY-4 | A regular employee, such as a leaver, is paid on a month's first cutoff but not the second. The employer share and EC are normally worked out on the second cutoff, so the remittance list showed ₱0 for them with no warning. Found 2026-11-20, with no such case in the data at the time. | Decided and built 2026-11-24 (compliance plan item 6). The leaver gets a **Contributions only payslip** on the second cutoff, which saves both amounts. If their final pay falls on the first cutoff, the whole month is worked out there. | Built |
| INV-2 | What does inventory track, and how will admins use it? | Answered 2026-11-27 and built: a movement ledger per item with receipts, releases, returns, write-offs, adjustments and counts (INV-2 to INV-15). | Built |

## Known risks

The Super Admin has chosen to accept these for now.

### Working time and pay

| ID | Risk | Effect | Accepted | Status |
|---|---|---|---|---|
| ATT-7 | The two short breaks may legally count as working time, but the system does not count them. | 30 minutes of every Present day may be unpaid overtime. | 2026-11-25 | Accepted risk |

#### ATT-7. Short breaks and unpaid overtime

- **How the day works:** The work day runs from 07:30 to 17:00 with a 1-hour lunch, which is 8.5 hours at work. The system pays 8 hours and treats the two 15-minute short breaks as not worked.
- **What the rule says:** DOLE's Handbook on Workers' Statutory Monetary Benefits (2024, Rules in Determining Compensable Working Hours) says that rest periods or coffee breaks of 5 to 20 minutes are compensable working time.
- **What could go wrong:** The extra 30 minutes of every Present day would be overtime that the system doesn't pay.
- **History:** The Super Admin accepted this on 2026-11-25, before the handbook was checked (compliance plan item 7).
- **How to fix it:** Either change the schedule to 8 hours with the breaks inside it, or pay the extra 30 minutes.

### Stockroom inventory

| ID | Risk | Effect | Accepted | Status |
|---|---|---|---|---|
| INV-10 | Counts are blind only on the count screen. Anyone with Inventory View can open the item's stock card and see the balance. | The Inventory Manager can see the balance before counting, so a count may match the record instead of the shelf. | 2026-11-27 | Accepted risk |

#### INV-10. Blind counts can be bypassed

- **Why it's accepted:** There is one Inventory Manager. A Count difference over 2% still waits for Inventory Approve (INV-11).
- **How to fix it:** Have someone else do a surprise count of a few items now and then, if differences look odd.
