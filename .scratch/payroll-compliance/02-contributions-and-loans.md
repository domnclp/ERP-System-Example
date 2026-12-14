# 2. Contributions and loans

| | |
|---|---|
| Priority | High: unpaid contributions carry SSS penalties of 2% a month (RA 11199 Sec. 22) and the employer owes them whether or not it deducted them (Sec. 19) |
| Size | Medium: the SSS base, maternity contributions, loan deductions |
| Depends on | The accountant's answers on PAY-7 and maternity. Item 3 builds the agency files from what this item saves |
| Status | Done 2026-11-27. Spec: [spec.md](../contributions-and-loans-DONE/spec.md). Tickets 01 to 06, all `done`, in [issues/](../contributions-and-loans-DONE/issues/). Last commit: `c50ede7` |

From [research.md](research.md) 2.3 and `payroll-check.md` (removed; in git at `1605e27`) sections 1, 2 and 7, plus the PAY-4 questions already in `documentation/requirements/open-questions.md`.

**Settled, don't reopen** (Super Admin, 2026-11-26): PhilHealth stays on daily rate × 26 (PAY-4). A month here is 26 working days or more.

**Works today** (checked 2026-11-26): the SSS 2025 schedule with EC ₱10 or ₱30 (SSS Circular 2024-006), PhilHealth 5% between ₱10,000 and ₱100,000 (PA2025-0002), Pag-IBIG up to ₱200 each on a ₱10,000 fund salary, the split across two cutoffs with the caps held, and the employer share for a leaver (the Contributions only payslip).

## 2.1 Taxable allowances never reach the SSS base

**Rule.** SSS contributions are on "compensation": all actual pay for employment (RA 11199 Sec. 8(f), unverified: Senate site 403). A reimbursement of costs isn't compensation.

**Today.** The base is gross pay less unused leave pay and the 13th month, plus basic corrections and wage differentials (`src/lib/payslip.ts:502`). Every other adjustment, ticked Taxable or not, is left out. Drivers' extras are adjustments ticked Taxable (PAY-7).

**Example.** Ramon, a driver at ₱645 a day, earns ₱16,770 in a month plus ₱3,000 in trip pay. With the trip pay his pay is ₱19,770 (SSS bracket ₱20,000). Without it, the bracket is ₱17,000. The company sends ₱450 less a month in SSS for him than the law may want, and his SSS benefits are lower later.

**Fix (depends on the accountant).**

- If trip pay is **pay** (a fixed amount per trip, paid whatever he spends): add taxable adjustments of a new **allowance** kind to `pay`, so SSS and Pag-IBIG see them. PhilHealth stays on basic salary.
- If it's a **reimbursement** (receipts, actual fuel or tolls): no change, and it should be unticked (not taxable either).

Either way the adjustment form needs to know which it is: a kind, not just the Taxable tick.

**Files.** `src/lib/payslip.ts` (`AdjustmentKind`, `pay`), the adjustment form, a migration for the kind, PAY-4, PAY-7, PAY-20.

## 2.2 Contributions during maternity leave

**Rule.** Unclear. RA 11210 and its rules (unverified) and the SSS maternity page (read) cover the benefit, not whether contributions continue. PhilHealth is on the monthly basic salary, which doesn't change during leave.

**Today.** Maternity leave days pay ₱0. Her money comes as two untaxed adjustments: the SSS benefit advance and the salary differential (PAY-27). Adjustments are outside the contribution base, so a month fully on maternity leave takes **no SSS, PhilHealth or Pag-IBIG**, employee or employer share. PhilHealth uses daily rate × 26, but the split takes nothing when pay is ₱0 (`splitContributions`, `payslip.ts:586`).

**Example.** Ana, ₱645 a day, starts 105 days of maternity leave on 2027-03-01. March and April: ₱0 pay, no contributions in the remittance lists. If SSS or PhilHealth expect them, March and April are short for her.

**Fix options.**

- A. Contributions go on from her monthly salary credit, and the company pays both shares (common practice; the salary differential is full pay).
- B. Employee share deducted from the salary differential, employer share as normal.
- C. Nothing during leave (today).

**For the accountant.** Which of A, B or C? Is the benefit advance outside SSS, PhilHealth and Pag-IBIG? (Already in open-questions.md, Statutory leave.)

## 2.3 No SSS or Pag-IBIG loan deductions

**Rule.** The employer collects and remits loan amortizations the agencies bill for their members: SSS salary, calamity and emergency loans (SSS Circular 2026-003 on emergency loans was seen only in search results, not opened), and Pag-IBIG multi-purpose and calamity loans (RA 9679, unverified). Late remittance carries penalties.

**Today.** No loan lines. The only way is an adjustment with a reason, so there's no running balance, no monthly amount, and the remittance lists don't show loans.

**Example.** SSS bills ₱1,200 a month for Lito's salary loan for 24 months. Someone has to remember to add a ₱600 deduction on every cutoff for two years, and add up the month's loan payments by hand for SSS.

**Fix (proposed).** A **loan** record per employee: agency, loan kind, monthly amortization, start month and end month (or count). Each cutoff takes half (or all on the second cutoff), like contributions, with the same net-pay-below-zero blocker. Loan payments show on the payslip and in a loan section of each agency's monthly list. Archive, never delete (ADR 0003).

**Files.** A migration (`employee_loans`, RLS with `has_permission('payroll', ...)`, revoked delete, a guard trigger and a pgTAP test), `src/lib/payslip.ts` (a deduction line), `cutoff-payroll.ts`, the employee page, the remittance pages, PAY-4, PAY-12, PAY-21.

## 2.4 Late and undertime, and the contribution bracket

**Already open** (open-questions.md, PAY-4): SSS and Pag-IBIG are on gross pay, so late and undertime never change the bracket. Should they be on pay less late? For the accountant.

## 2.5 PhilHealth for a leaver in a month's first half

**Already open** (open-questions.md, PAY-4): the system takes a full month of PhilHealth for someone who leaves on the 10th. For the accountant.

## Questions for the grill

1. **Drivers' trip pay: fixed per trip, or receipts?** Recommended: ask the owner how it's paid today; fixed amounts are pay (SSS and tax), receipts are reimbursements (neither).
2. **Maternity contributions: A, B or C?** Recommended: A until the accountant says otherwise, since the employer is liable for missed months.
3. **How many employees have SSS or Pag-IBIG loans today?** Decides whether 2.3 is built before go-live. Recommended: build it before 2027 if more than a few.
4. **Loans: half on each cutoff, or all on the second?** Recommended: half and half, like SSS, so net pay is even.
5. **2.4 and 2.5**: confirm with the accountant together with 2 and the other PAY-4 items.

## Grill decisions

- 2026-11-27: build 2.3 (loans) before go-live.
- 2026-11-27: the accountant questions go in one list, `open-questions.md` A2 to A6, done.
- 2026-11-27, 2.1: the SSS and Pag-IBIG base takes every adjustment ticked Taxable (a taxable deduction lowers it); other benefits stay out. This reverses PAY-20's rule that Other back pay and Other overpaid pay don't count. No new kind, no migration.
- 2026-11-27, 2.2 (option D): during maternity leave, contributions go on from her usual monthly salary (daily rate x 26). Her share is deducted on the payslip as usual, and the employer share is paid as usual. The salary differential stays full pay less the SSS benefit: deducting her shares on the payslip gives the same net as DOLE Department Advisory 01 s. 2019. Sources: PhilHealth FAQ on PC 2020-0005, DOLE DA 01 s. 2019 (through Alburo Law).
- 2026-11-27, 2.3: the term is **government loan**. Payroll edit enters it on the employee page: agency, loan kind, monthly amount, first and last month from the agency's billing. A changed amount archives the loan and starts a new one. Half on each cutoff (all on the second when there's no first-cutoff payslip). Taken after contributions. What net pay can't cover shows as not taken on the payslip and the loan list, never a blocker. A leaver's final pay takes only that month's payment (open-questions A6). Archive, never delete.
- 2026-11-27, 2.2: a month with any maternity leave day uses the higher of the month's pay and her usual monthly salary (daily rate x 26). A share her pay can't cover is paid by employer, as today, and never taken back later.
- 2026-11-27, 2.3: two active loans of one kind may run in the same months (spec story 34, PAY-4). The one-per-kind database check is dropped (`c50ede7`). A loan replaced mid-month takes its new amount less what the archived loan already took.
- 2026-11-27, 2.3: loan kinds are a fixed list: SSS salary loan, SSS calamity loan, Pag-IBIG multi-purpose loan, Pag-IBIG calamity loan. A payment not taken isn't carried to the next cutoff or paid by the company. The loan list shows it, and the admin updates the loan from the agency's next billing.

## Docs to update when built

PAY-4, PAY-7, PAY-12, PAY-20, PAY-21, PAY-27, open-questions.md (close what's answered), `CONTEXT.md` (allowance, loan), the Contributions Help page.
