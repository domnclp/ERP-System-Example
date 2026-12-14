# 1. Tax and the 13th month

| | |
|---|---|
| Priority | High: every 2316 and every December run uses these numbers |
| Size | Medium: a benefit kind of adjustment, a dated de minimis setting, one 13th-month base change, one reminder |
| Depends on | Nothing. Item 2 (drivers' extras) shares the PAY-7 question |
| Status | Built 2026-11-26 (commits 47f4682, f804b49, 3bed07a, 9abc1e6) |

From [research.md](research.md) 2.1 and 2.2 and `payroll-check.md` (removed; in git at `1605e27`) sections 2 and 3. Go-live is 2027-01-01 (Super Admin, 2026-11-26), so every rule here applies from the first real year, 2027.

## 1.1 The ₱90,000 cap counts only the 13th month

**Rule.** The 13th month **and other benefits** are tax-free together up to ₱90,000 a year (NIRC Sec. 32(B)(7)(e); RR 11-2018 Sec. 2.78.1(B)(11), read on bir.gov.ph). "Other benefits" include bonuses, the part of a de minimis benefit over its ceiling, and unused leave past the de minimis days.

**Today.** `yearTaxablePay` (`src/lib/yearly.ts:37-40`) adds the payslips' taxable pay plus the 13th month over ₱90,000. Nothing else counts toward the cap. An adjustment is either ticked Taxable, so it goes into that cutoff's taxable pay in full (`src/lib/payslip.ts:484-489`), or left unticked, so it's never taxed and never counted. The adjustment kinds are `other` and `wage_differential` (`payslip.ts:169`).

**Example.** Maria earns ₱18,000 a month. Her 13th month is ₱18,000. In December she gets a ₱20,000 Christmas bonus.

- Ticked Taxable: the ₱20,000 is taxed on December's cutoff. The law says ₱18,000 + ₱20,000 = ₱38,000 is under ₱90,000, so none of it is taxable. She's over-withheld.
- Unticked: it's never taxed. Correct for Maria, but a manager on ₱80,000 a month with a ₱60,000 bonus would have ₱80,000 + ₱60,000 = ₱140,000, so ₱50,000 should be taxed. The system taxes nothing, and the company is liable for the tax it didn't withhold (NIRC Sec. 251).

**Fix (proposed).** A third adjustment kind, **benefit**, for bonuses and other benefits. It's never taxed on its cutoff. `yearTaxablePay` adds 13th month + benefits + leave days past the de minimis, and taxes only what's over ₱90,000. The year-end adjustment (PAY-23) and the 2316 (PAY-21) then use it with no other change.

**Files.** `src/lib/payslip.ts` (`AdjustmentKind`, the taxable step), `src/lib/yearly.ts` (`yearTaxablePay`, `certificateFigures`), a migration adding the kind to the adjustments check, the adjustment form under `src/app/(app)/payroll/cutoffs/`, `pdf/reports.tsx` (the 2316 box for 13th month and other benefits).

**Tests.** `yearly.test.ts`: Maria's case (₱0 taxed), the manager's case (₱50,000 taxed), a year with no benefits (unchanged). `payslip.test.ts`: a benefit adjustment adds nothing to the cutoff's taxable pay.

## 1.2 The unused leave de minimis is 12 days from 2026

**Rule.** RR 29-2025 raised the tax-free monetized unused vacation leave from 10 to 12 days a year for private employees, effective 2026-01-06 (BIR digest, read; PwC and KPMG alerts, secondary).

**Today.** `NON_TAXABLE_UNUSED_LEAVE_DAYS = 10` (`src/lib/payslip.ts:162`), also used in `yearly.ts:90-92` (the 2316's de minimis figure), the comment at `payslip.ts:423`, the 2316 label in `src/lib/pdf/reports.tsx:368`, PAY-9 and the Deductions Help page (`src/app/(app)/help/payroll/deductions/page.tsx:196`). Days past it go straight into that cutoff's taxable pay (`taxedUnusedLeave`).

**Example.** Today the yearly balance is 5 annual days, so nobody passes 10 or 12. It matters only if leave carries over or the balance grows.

**Fix (proposed).** Make it 12, or a dated setting like the minimum wage (12 from 2026-01-06) so the next BIR change is a data entry. Days past it count toward the ₱90,000 cap (1.1) instead of straight into taxable pay.

**Files.** The places above, and the tests in `payslip.test.ts` and `yearly.test.ts` that use 10 days.

## 1.3 De minimis ceilings aren't checked

**Rule.** RR 29-2025 (read) sets the tax-free ceilings: rice ₱2,500 a month, uniform and clothing ₱8,000 a year, actual medical assistance ₱12,000 a year, laundry ₱400 a month, medical cash allowance to dependants ₱333 a month, achievement awards ₱12,000 a year, CBA and productivity benefits ₱12,000 a year. The part over a ceiling is an "other benefit" under the ₱90,000 cap.

**Today.** Any adjustment can be left unticked and is then tax-free with no limit. Nothing knows what an allowance is for.

**Example.** A ₱3,000 monthly rice allowance left unticked: ₱500 a month (₱6,000 a year) should count toward the ₱90,000 cap. The system ignores it.

**Fix (options).**

- A. A list of de minimis kinds with their ceilings (a dated settings table, like the contribution tables). An adjustment picks a kind; the part over the ceiling becomes a benefit (1.1).
- B. No kinds: a warning when an unticked adjustment's reason looks like an allowance. Weak.
- C. Leave it to the bookkeeper, and say so on the Help page. The company may pay no de minimis today.

Recommended: ask first whether the company pays any de minimis today. If not, C now and A when one starts.

## 1.4 Tax on a minimum wage earner's extras each cutoff

**Rule.** RR 11-2018 Sec. 2.78.1(B)(13) (read): a minimum wage earner's other taxable income is taxed. It doesn't say whether per cutoff or at year end.

**Today.** Each cutoff runs the semi-monthly table on the extras alone (`payslip.ts:486-488`). Below ₱10,417 a cutoff that's ₱0, so in practice it all lands on the year-end adjustment.

**For the accountant.** Is that fine, or should the semi-monthly table use the full pay to pick the bracket? Both give ₱0 at today's amounts.

## 1.5 Wage differentials are left out of 13th-month basic pay

**Rule.** PD 851: the 13th month is 1/12 of the basic salary earned in the year. A wage differential is basic salary paid late (the new minimum wage from its effective date, PAY-24). A back-pay correction for underpaid days is basic salary too.

**Today.** Basic pay is set from the payslip's earnings parts (`payslip.ts:429`) and leaves out every adjustment (`yearly.ts:11-14`, PAY-8). The wage differential is an adjustment.

**Example.** A wage order raises Pedro from ₱645 to ₱680 on 2027-10-26, and the differential of ₱35 × 3 days = ₱105 is paid on the next cutoff. His 13th month should include ₱105 ÷ 12 = ₱8.75. It doesn't.

**Fix (proposed).** Add `wage_differential` adjustments to the payslip's basic pay when it's saved, so `thirteenthMonth` picks them up with no change. Back-pay corrections need their own kind first (or the benefit kind from 1.1 must not be mixed up with them). Bump the payslip version; saved payslips keep what they saved (ADR 0006).

**Files.** `src/lib/payslip.ts` (where `basicPay` is set), `src/lib/yearly.ts` (comment), PAY-8, `payslip.test.ts`, `yearly.test.ts`.

## 1.6 A Dec 24 reminder on the 13th month page

**Decided** (Super Admin, 2026-11-26): show a deadline reminder on the 13th month page. No payment record.

**Rule.** PD 851: paid on or before December 24.

**Today.** The 13th month page (`src/app/(app)/payroll/reports/thirteenth-month/page.tsx`) shows the register as DRAFT until December's second cutoff is approved, which is after Dec 24 (PAY-10).

**Fix (proposed).** From December 1, a notice at the top: "Pay the 13th month by December 24." It stays until Dec 24, then turns into a warning if the year's register is still a draft. Follow `DESIGN.md` for notices (no pill).

**To settle in the grill.** How does the company pay the 13th month before December's second cutoff closes? Today the register counts that cutoff's basic pay. Options: pay on Dec 15's figures and add the rest as an adjustment in January (PAY-10 allows it), or estimate the last cutoff.

## Questions for the grill

1. **Does the company give bonuses or other benefits beyond the 13th month?** Decides whether 1.1 is needed before 2027. Recommended: build 1.1 anyway; a single Christmas bonus triggers it.
2. **Does it pay any de minimis (rice, uniform, medical, laundry)?** Recommended: if none, option C for 1.3.
3. **The 12 days: a constant or a dated setting?** Recommended: a dated setting, since BIR changes it every few years.
4. **Back-pay corrections: their own adjustment kind?** Recommended: yes, `basic_correction`, counted in basic pay with the wage differential.
5. **How is the 13th month paid by Dec 24** when December's second cutoff isn't done? Recommended: pay on figures to Dec 15, and the rest as an adjustment on the first January cutoff.
6. **1.4 for the accountant**: keep the semi-monthly table on the extras alone? Recommended: keep it until the accountant says otherwise.

## Settled in the grill (Super Admin, 2026-11-26)

- **Q1** The company gives bonuses: build 1.1 before go-live.
- **Q4** The company pays no de minimis: option C for 1.3. The Deductions Help page says an unticked allowance is tax-free with no limit and the bookkeeper checks the ceilings. Build option A when the first de minimis starts.
- **Q6** Split the form's "Back pay or a missed day" into **Unpaid days worked** and **Other back pay**. Unpaid days worked is saved as its own kind and counts in basic pay with the wage differential. Overpaid days taken back lowers basic pay the same way. Other back pay (holidays, overtime) stays out of basic pay.
- **Q8** 1.4 stays as built. Recorded for the accountant in `open-questions.md` (PAY-14).

- **Q2** The kind is **Other benefit** (glossary): bonuses, productivity incentives, loyalty awards, gifts, de minimis past its ceiling. Added to pay only, never a deduction. Allowances, reimbursements, refunds and back pay aren't other benefits.
- **Q3** An other benefit is never taxed on the cutoff that pays it. The part of other benefits plus the 13th month over ₱90,000 is taxed in the year-end tax adjustment (PAY-23). The payslip warns when one cutoff's other benefits alone pass ₱90,000.
- **Q5** The unused leave de minimis is a constant, 12 (RR 29-2025), not a dated setting: unused annual leave can't pass 5 days.

- **Q7** Option B. By Dec 24 the 13th month is paid in full: basic pay on approved payslips, plus the rest of December estimated at full attendance. After December's second cutoff is approved, a shortfall is paid as an adjustment on the first January cutoff. An overpayment is kept by the company, so no wage deduction is needed.

Round 2:

- **R2-Q1** The estimate always covers Dec 16–31. Dec 1–15 is approved a day or two after it ends, so **Pay 13th month** waits for it to be approved.
- **R2-Q2** An estimated day is each working day on the employee's schedule that isn't a holiday, at their daily rate on Dec 1–15. Example: 11 days × ₱645 ÷ 12 = ₱591.25.
- **R2-Q3** A **Pay 13th month** step on the 13th month page saves each employee's amount and the date, never edited afterwards. This replaces "nothing records the payment" (PAY-8, 1.6) for the 13th month.
- **R2-Q5** A leaver between Dec 16 and 31: final pay's 13th month is the year so far less what was paid by Dec 24, never below ₱0. An overpayment is kept.
- **R2-Q6** From Dec 1 a notice: "Pay the 13th month by December 24." From Dec 25, if Pay 13th month isn't saved, a warning: "The 13th month was due December 24. Pay it now." Both go once it's saved. No pill.
- **2316** Other benefits and the 13th month in the non-taxable box up to ₱90,000, the excess in the taxable box.

- **R2-Q4** The January true-up counts in the earned year (2027) on the 13th month register, and in the paid year (2028) for tax and the 2316. For the accountant to confirm (`open-questions.md`, PAY-8).

All questions settled. Next: `/to-spec`.

## Docs to update when built

PAY-8, PAY-9, PAY-14, PAY-20, PAY-23 (`documentation/requirements/payroll-*.md`), the Deductions and 13th month Help pages, `CONTEXT.md` (benefit, de minimis), `DESIGN.md` payroll file for the reminder.
