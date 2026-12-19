# Open questions

This page collects every question about the system that still needs an answer, and every risk that has been knowingly accepted. It is written for people. Agents read the shorter [open-questions-for-agents.md](open-questions-for-agents.md). When you change one file, change the other in the same edit.

The code in front of each question (for example **PAY-4**) is its requirement ID. The full requirement is in the topic file for that prefix. Terms are defined in [CONTEXT.md](../CONTEXT.md). [Back to the requirements index](../REQUIREMENTS.md).

## At a glance

| Section | Who answers | Items |
|---|---|---|
| [Questions for the tax accountant](#questions-for-the-tax-accountant) | Tax accountant, with the bookkeeper and law adviser | 17 |
| [Other open questions](#other-open-questions) | Super Admin, HR, and outside parties | 10 |
| [Deferred decisions](#deferred-decisions) | Super Admin, at a later date | 6 |
| [Recently answered](#recently-answered) | No answer needed | 3 |
| [Known risks](#known-risks) | Accepted by the Super Admin | 4 |

## What the statuses mean

| Status | Meaning |
|---|---|
| **Open** | Nobody has answered yet. |
| **To confirm** | The system already works a certain way. We need you to confirm that it is correct. |
| **Deferred** | We agreed to decide this later. |
| **Decided** | The question is answered, and the system will follow the answer once it's built. |
| **Built** | The question is answered and the system already follows the answer. |
| **Accepted risk** | We know about the problem and have chosen to live with it for now. |

## Questions for the tax accountant

Each question comes with a short background, so you can answer it without opening the system. "Today" describes what the system currently does.

The Help page **Questions for the accountant** (Help › Payroll) lists these questions and PAY-22 for the Super Admin to go through with the accountant. When a question here is added or answered, change that page too.

### A. Contributions (SSS, PhilHealth and Pag-IBIG)

We agreed on 2026-11-27 to send questions A2 to A6 together in one list. Their background is in `.scratch/payroll-compliance/02-contributions-and-loans.md` (removed; in git at `85178ed`).

| No. | ID | Question for you | Status |
|---|---|---|---|
| A1 | PAY-4 | Do the contribution tables loaded in the system match the official SSS, PhilHealth and Pag-IBIG circulars? | Settled 2026-12-19 |
| A2 | PAY-4, PAY-20 | Should taxable adjustments count toward the SSS contribution base? | Open |
| A3 | PAY-27 | How should contributions be handled while an employee is on maternity leave? | Open |
| A4 | PAY-4 | Should SSS and Pag-IBIG be based on the month's pay after late and undertime are taken out? | Settled 2026-12-14 |
| A5 | PAY-4 | Is a full month of PhilHealth owed for someone who leaves in the first half of a month? | Open |
| A6 | PAY-4 | Should final pay take a leaver's whole remaining SSS or Pag-IBIG loan balance? | Settled 2026-12-14 |

#### A1. Contribution tables

- **Background:** The system comes with preloaded contribution tables. Our sources disagreed on the salary threshold for the SSS Employees' Compensation (EC) amount.
- **Settled by:** A check against the circulars, 2026-12-19: all three tables match SSS Circular 2024-006, PhilHealth Circular 2020-0005 and Pag-IBIG Circular 460 (Grant Thornton's copy). SSS's table shows EC of ₱10 for pay below ₱14,750 and ₱30 from ₱14,750, as the system has it.
- **Still to do:** PhilHealth's circular lists rates through 2025 only. Check in January 2027 that no agency has issued new rates ([FIRST-PAYROLL.md](../FIRST-PAYROLL.md#2-get-the-answers-that-change-the-numbers)).

#### A2. Taxable adjustments and the SSS base

- **Background:** An adjustment is an amount added to or deducted from a payslip, with a reason. Examples are a driver's trip allowance, or back pay for a holiday that went unpaid.
- **Today:** Every adjustment ticked Taxable counts, and a taxable deduction lowers the base. Basic corrections and wage differentials always count. Other benefits stay out. Decided by the Super Admin 2026-11-27.
- **Raised:** 2026-11-26.

#### A3. Contributions during maternity leave

- **Question in full:** Should contributions continue on her usual monthly salary, with her share deducted as usual and the employer share paid as usual?
- **What our sources say:** The PhilHealth FAQ on PC 2020-0005 says the employer must keep paying contributions during maternity leave. DOLE Department Advisory 01 s. 2019 takes the employee shares out of full pay when working out the salary differential.
- **Today:** Yes to the question above. Contributions continue on at least her usual monthly salary (daily rate × 313 ÷ 12 since 2026-12-14). Her share comes out of her pay and maternity pay. The company pays what they can't cover and never takes it back. Decided by the Super Admin 2026-11-27.
- **Raised:** 2026-11-24.

#### A4. Late and undertime

- **Today:** SSS and Pag-IBIG are based on the month's pay less late and undertime, so late can move an employee into a lower bracket. Built 2026-12-14. Payslips saved before then stay on gross pay.
- **Raised:** 2026-11-20.
- **Settled by:** The owner, 2026-12-14: yes. RA 11199 Sec. 8(f) counts all actual pay. Bonuses still stay out of the SSS base until the SSS branch confirms they count.

#### A5. PhilHealth for a leaver

- **Today:** The system charges a full month of PhilHealth on the employee's monthly basic salary, even when they leave in the first half of the month.
- **Raised:** 2026-11-24.

#### A6. Government loans at final pay

- **Background:** The company deducts SSS and Pag-IBIG loan payments the agencies bill each month (government loans).
- **Today:** Final pay takes an SSS loan's whole remaining balance, as far as net pay covers. The final payslip warns of what it couldn't take, to report to SSS by the last day of the month after the last day of work. A Pag-IBIG loan takes that month's payment only, and Pag-IBIG bills the rest to the leaver. Built 2026-12-14.
- **Raised:** 2026-11-27.
- **Settled by:** The Super Admin, 2026-12-14: yes for SSS loans. SSS Circular 2025-004 makes the employer deduct the whole balance and report what's left. No such rule was found for Pag-IBIG. The system keeps no loan balance, so check the figure against SSS's billing.

### B. Withholding tax, the 13th month and BIR 2316

| No. | ID | Question for you | Status |
|---|---|---|---|
| B1 | PAY-14 | Is our minimum wage earner tax exemption correct? | Settled 2026-12-19 |
| B2 | PAY-14 | For a minimum wage earner's other taxable pay, should the tax bracket come from that pay alone, or from their full pay? | To confirm |
| B3 | PAY-21 | Are our three BIR 2316 choices for a minimum wage earner correct? (For the bookkeeper.) | To confirm |
| B4 | PAY-8 | Is it correct to count a January 13th-month shortfall in one year for the 13th month register and in the next year for tax? | To confirm |

#### B1. Minimum wage earner exemption

- **Today:** An employee is a minimum wage earner when their daily rate on the cutoff's last day is at or below the minimum wage in force (for example, ₱645 in the office's area). Their minimum wage pay, holiday pay, premiums, overtime and night differential are tax exempt. Their other taxable pay is still taxed.
- **Settled by:** The Super Admin, 2026-12-19. The system already exempts minimum wage earners, so this no longer waits for the accountant.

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
| C1 | PAY-27 | Is the maternity salary differential taxed? | Open |
| C2 | PAY-27 | Is the SSS maternity benefit advance untaxed, and left out of the SSS, PhilHealth and Pag-IBIG base? | Open |
| C3 | PAY-27 | When a mother gives some of her leave days to the father or a caregiver, does SSS pay any of those days back? | To confirm |

#### C1. Maternity salary differential

- **Background:** The salary differential is the employee's full pay less the SSS maternity benefit.
- **What our sources say:** They conflict. DOLE Department Advisory 01 s. 2019 says the differential is taxable and part of basic salary for the 13th month. In November 2019, DOLE said it is tax exempt.
- **Today:** It is untaxed. It counts toward the 13th month, as DOLE's handbook says (Super Admin, 2026-12-15).

#### C2. SSS maternity benefit advance

- **Background:** This is the SSS maternity benefit that the employer pays to the employee in advance.

#### C3. Maternity leave days given to the father or a caregiver

- **Background:** RA 11210 Sec. 6 lets the mother give up to 7 days of her leave to the father or a caregiver. Its rules (IRR Rule VIII) say their employer grants them as leave with pay.
- **Today:** Each day is paid at the daily rate, like paternity leave (Super Admin, 2026-12-15).
- **To confirm:** Ask SSS whether any of those days is paid back, and whether the mother's salary differential covers them.

### D. Late deductions on premium days

| No. | ID | Question for you | Status |
|---|---|---|---|
| D1 | PAY-13 | Is our late rate on premium days correct? | Settled 2026-12-19 |

#### D1. Late rate on premium days

- **Background:** A premium day is a rest day or holiday that pays more than an ordinary day. We worked out this rate from DOLE's holiday pay rules, because we found no DOLE rule for late on these days.
- **Today:** Each hour of late is priced at that day's rate, less what the day pays when not worked:

| Day worked | Rate used for late |
|---|---|
| Ordinary day | 100% |
| Rest day or special non-working day | 130% |
| Special day that falls on a rest day | 150% |
| Regular holiday | 100% |
| Regular holiday that falls on a rest day | 160% |

- **Checked 2026-12-19:** The [Omnibus Rules, Book III](https://library.laborlaw.ph/omnibus-rules-book-3/) (Rule III Sec. 7, Rule IV Secs. 3 to 6) set the pay for working these days and say nothing about late. We haven't checked DOLE's handbook.
- **Why it matters:** The method changes the pay. At ₱800 a day, one hour late on a regular holiday pays ₱1,500 our way, because the holiday pay stays whole. Paying 200% only for the 7 hours worked gives ₱1,400.
- **Settled by:** The Super Admin, 2026-12-19: the rates stay as built.

### E. Stockroom inventory

| No. | ID | Question for you | Status |
|---|---|---|---|
| E1 | INV-10 | Is the stockroom stock BIR inventory? If so, we need a full count every December. | Settled 2026-12-06 |

#### E1. Stockroom stock and BIR

- **Background:** BIR expects a book of inventories (quantity, description, unit and total cost). Some taxpayers must also file an annual inventory list within 30 days after the year ends (RR V-1; RMC 57-2015; soft copy only since RMC 8-2023). These rules come from law-database copies and accounting-firm summaries, because bir.gov.ph couldn't be read.
- **Today:** Anyone with Inventory Create counts the items they pick, when they choose (INV-10). There is no daily count list and no monthly Office count. The Year-end count of each stockroom was built 2026-12-06 (INV-10); the year-end list is still to come.
- **If yes:** We add a year-end full count of both stockrooms and a download of the year-end balances with their cost.
- **Settled by:** The Super Admin, 2026-12-06: yes, both stockrooms. Stock is valued at the moving weighted average. A year-end count and a year-end list come with the first year in the system, 2027 (inventory goes live the first week of January 2027). A saved year-end list locks its year ([ADR 0008](../adr/0008-closed-inventory-year-never-changes.md)). The details are in INV-10 and INV-20.

### F. Leavers and BIR filing

| No. | ID | Question for you | Status |
|---|---|---|---|
| F1 | PAY-26 | Is retirement pay under RA 7641 tax-exempt, and which BIR 2316 box does it go in? | Open |
| F2 | PAY-21 | Is the company a micro or small taxpayer under EOPT? | Open |
| F3 | PAY-21 | Do you file the Monthly withholding return (BIR 1601-C) on eBIRForms or on eFPS? | To confirm |

#### F1. Retirement pay

- **Background:** The company has no retirement plan, so RA 7641 applies. An employee who retires aged 60 to 65 after at least 5 years of service gets 22.5 days of pay for each year of service. NIRC Sec. 32(B)(6) exempts qualifying retirement pay from tax. We haven't checked the official text.
- **Today:** Built as planned, pending your answer. Final pay works out the amount and saves it as **retirement pay**: untaxed, outside the 13th month and contributions, and in the 2316's non-taxable "salaries and other forms of compensation" box (item 37). Is that right, and is that the box?

#### F2. Taxpayer size

- **Background:** Under EOPT (RA 11976), micro and small taxpayers pay a 10% surcharge on a late return instead of 25%, and lower interest. Size is decided by gross sales.
- **Why we ask:** It sets the penalty if a return is late. It changes no figure in the system.

#### F3. eBIRForms or eFPS

- **Background:** Payroll › Reports & Exports lists each month's 1601-C figures in the form's item order, for typing in (PAY-21). We don't know which of the two you use.
- **Why we ask:** The filing deadlines differ between the two.
- **Today:** The system shows the 10th, eBIRForms' due date. eFPS is due the 11th to the 15th, so the 10th is on time either way (Super Admin, 2026-12-15). Your answer only changes the docs.

## Other open questions

### HR and payroll operations

| ID | Question | Who answers | Status |
|---|---|---|---|
| PAY-16 | Does the year have two regular holidays on one date? Check each year when the holidays are entered. If it does, build that first: the Holidays page allows only one holiday per date, and the pay is 200% unworked, 300% worked and 390% worked on a rest day (DOLE handbook, not checked). 2027 has none (Proclamation 1427; the two Eid dates come by separate proclamations). Found 2026-12-14. | Super Admin | Open |
| PAY-15 | Can we get a past Excel payroll (names removed) to check the calculations to the centavo? | Super Admin | Dropped 2026-12-19: no check against Excel |
| PAY-22 | What upload format does each government agency require? The files built 2026-12-11 are unconfirmed. PhilHealth's follows the 2017 EPRS advisory: does it still apply, and does EPRS want a header row? SSS and Pag-IBIG get a plain CSV until someone gets the R3 File Generator layout and the eSRS template. | Each agency | Open |
| PAY-10 | What format does the bank require for payout uploads? Should the system keep bank account numbers? | Bank and Super Admin | Open |

### Scope of the system

| ID | Question | Who answers | Status |
|---|---|---|---|
| SYS-10 | Which admin does what from day to day, such as entering attendance, checking payslips and approving payroll? | Each admin | Open |

### Hardware, access and security

| ID | Question | Who answers | Status |
|---|---|---|---|
| ATT-2 | Does the SpeedFace-V3L (Lite) terminal send its data (ADMS) over HTTPS? Its datasheet lists ADMS and a LAN port, but not HTTPS. Device test with [FIRST-PAYROLL.md](../FIRST-PAYROLL.md#7-connect-the-face-terminal) step 7 items 9 to 11, the week of 2026-12-14. The default admin password and comm key change right after it, before the first face is registered. | Device check or supplier | Open |
| ACC-9 | Who will be the second Super Admin? | Super Admin | Settled 2026-12-14 |
| ACC-12 | Should a sign-in have a maximum length (for example, 12 hours)? | Super Admin | Settled 2026-12-16: 9 hours |
| ACC-14 | Should Cloudflare Access or Vercel Firewall sit in front of the site, so strangers can't reach the sign-in page? | Super Admin | Settled 2026-12-16: Vercel Firewall |

### Design

| ID | Question | Who answers | Status |
|---|---|---|---|
| DES-3 | Can we get the real logo file? | Super Admin | Open |

## Deferred decisions

| ID | To be decided | Status |
|---|---|---|
| ACC-11 | Signing out after 1 hour without activity. | Settled 2026-12-16; built 2026-12-19 |
| INV-5 | An item screen that shows where the item was bought, with each supplier's address, phone number and contact person. Receipts already has each supplier's details (INV-16). | Deferred |
| REC-9 | Registering with the National Privacy Commission, or filing a sworn declaration. About 120 employees is under the 250 threshold in NPC Circular 2022-04 (not verified). The Super Admin judged it not needed for now (2026-12-14). | Deferred |
| INV-15 | Downloads of the stock card, Movements and the item list, and each item's stock value at a month's end (a Month-end list built from the Year-end list, INV-20). Also the deferred INV-4 unit conversion, INV-18 and INV-19. Ask the bookkeeper and the Procurement Head after the first month of real use, at the end of January 2027 (Super Admin, 2026-12-14). | Deferred |

## Recently answered

Kept here for reference. You don't need to answer these.

| ID | Question | Answer | Status |
|---|---|---|---|
| PAY-4 | A regular employee, such as a leaver, is paid on a month's first cutoff but not the second. The employer share and EC are normally worked out on the second cutoff, so the remittance list showed ₱0 for them with no warning. Found 2026-11-20, with no such case in the data at the time. | Decided and built 2026-11-24 (compliance plan item 6). The leaver gets a **Contributions only payslip** on the second cutoff, which saves both amounts. If their final pay falls on the first cutoff, the whole month is worked out there. | Built |
| PAY-9 | Should annual leave be renamed **service incentive leave**, and follow the law's rule of 12 months of service before the first 5 days? | Answered by the Super Admin 2026-12-14. Rename it everywhere. Keep the rules: days start from the hire month, a company benefit more generous than the law. Built 2026-12-14 (compliance plan item 4). | Built |
| INV-2 | What does inventory track, and how will admins use it? | Answered 2026-11-27 and built: a movement ledger per item with receipts, releases, returns, write-offs, adjustments and counts (INV-2 to INV-15). | Built |

## Known risks

The Super Admin has chosen to accept these for now.

### Working time and pay

| ID | Risk | Effect | Accepted | Status |
|---|---|---|---|---|
| ATT-7 | The two short breaks may legally count as working time, but the system does not count them. | 30 minutes of every Present day may be unpaid overtime. | 2026-11-25 | Accepted risk |
| PAY-24 | Contractual and project-based employees pay no SSS, PhilHealth, Pag-IBIG or withholding tax, and may be paid below the minimum wage. | If they count as employees under the law, the company owes their contributions, tax and wage differences, with penalties. | 2026-12-16 | Accepted risk |

#### ATT-7. Short breaks and unpaid overtime

- **How the day works:** The work day runs from 07:30 to 17:00 with a 1-hour lunch, which is 8.5 hours at work. The system pays 8 hours and treats the two 15-minute short breaks as not worked.
- **What the rule says:** DOLE's Handbook on Workers' Statutory Monetary Benefits (2024, Rules in Determining Compensable Working Hours) says that rest periods or coffee breaks of 5 to 20 minutes are compensable working time.
- **What could go wrong:** The extra 30 minutes of every Present day would be overtime that the system doesn't pay.
- **History:** The Super Admin accepted this on 2026-11-25, before the handbook was checked (compliance plan item 7). Kept on 2026-12-15 after the rule was checked (Labor Code Art. 84; Omnibus Rules Book III, Rule I, Sec. 7).
- **How to fix it:** Either change the schedule to 8 hours with the breaks inside it, or pay the extra 30 minutes.

#### PAY-24. Non-regular pay without contributions, tax or the minimum wage

- **What the owner decided:** Only regular employees pay contributions and withholding tax and must earn at least the minimum wage (2026-12-16). It reverses the 2026-11-21 decision that covered everyone.
- **What the rule says:** The SSS, PhilHealth and Pag-IBIG laws cover every employee, whatever their employment type. Wage Order No. IV-A-23 Sec. 4 sets the minimum for every private-sector worker in the region. A contractual or project-based worker is still an employee unless they're an independent contractor.
- **What could go wrong:** An inspection or a worker's complaint could make the company pay the missed contributions, tax and wage differences, with penalties.
- **How to fix it:** Ask the law adviser whether these workers are employees. If they are, make the type a label only again, as it was from 2026-11-21.

### Stockroom inventory

| ID | Risk | Effect | Accepted | Status |
|---|---|---|---|---|
| INV-10 | Counts are blind only on the count screen. Anyone with Inventory View can open the item's stock card and see the balance. | The Inventory Manager can see the balance before counting, so a count may match the record instead of the shelf. | 2026-11-27 | Accepted risk |

#### INV-10. Blind counts can be bypassed

- **Why it's accepted:** There is one Inventory Manager. A Count difference over 2% still waits for Inventory Approve (INV-11).
- **How to fix it:** Have someone else do a surprise count of a few items now and then, if differences look odd.

### Employee privacy

| ID | Risk | Effect | Accepted | Status |
|---|---|---|---|---|
| REC-9 | Face consent is required to work here, so it can't be refused. | Under the Data Privacy Act, consent that can't be refused may not count as consent, which leaves the face template without a clear legal basis. | 2026-12-14 | Accepted risk |

#### REC-9. Face consent that can't be refused

- **Why it's accepted:** Attendance runs on the face terminal, and the Super Admin settled the privacy rules without a lawyer. The privacy notice says plainly that face consent is required for the job.
- **How to fix it:** Ask a lawyer whether the employment contract covers the face template, or offer a PIN on the terminal to anyone who refuses.
