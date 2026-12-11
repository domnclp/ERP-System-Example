# Payroll check after the DOLE and BIR compliance work

Moved here from `.scratch/dole-bir-compliance/` on 2026-11-26; that folder and `.scratch/field-staff-attendance/` are merged into this one or removed. Checked 2026-11-26 against `main` with the uncommitted work in the tree. Read only: no code, docs or migrations changed. This is a check, not legal advice. Anything marked gap or wrong goes to the accountant or a labor lawyer before the code changes.

How sources are marked:

- **Read**: the primary source was opened and read today.
- **Earlier**: read first-hand by `research.md` on 2026-11-14, and not re-opened today.
- **Unverified**: the primary source couldn't be opened. dole.gov.ph and pwc.com returned 403. SSS Circular 2024-006, PhilHealth PA2026-0001 and RR 11-2018 Annex E are scanned images with no text to read. Labor Code text comes from chanrobles.com and lawphil.net, which are private copies of the official text.

## Verdict

Payroll mostly works as the plan intended. Plan items 1 to 10 are in the code and tested, and every unit test passes. The pay math matches the law: premiums, overtime, night differential, the SSS, PhilHealth and Pag-IBIG tables, the TRAIN tables, the minimum wage earner rule and final pay. The plan isn't complete, though. Several findings from the earlier research (`.scratch/payroll-compliance/research.md`) never became plan items. The most serious is the **mid-year start**: the system can't hold this employer's own pay, tax and 13th-month basic pay from before go-live. If the first real payroll runs in 2026, the 13th month, the year-end tax adjustment and every 2316 for 2026 come out wrong. The biggest security gap is that **Attendance View and Payroll View can read every employee's TIN, SSS, PhilHealth and Pag-IBIG numbers, home address and birth date**, because the `employees` policy limits rows, not columns.

## 1. Checklist

| Rule | Source | Code | Status | Note |
|---|---|---|---|---|
| Minimum wage, office area (Extended Metropolitan Area, non-agriculture): ₱645 | [WO IVA-23](https://nwpc.dole.gov.ph/wp-content/uploads/2026/10/Wage-Order-No.-IVA-CALABARZON-23.pdf) Sec. 1-2 table (₱600 + ₱45). Read | `src/lib/rates.ts:22-23`, `supabase/migrations/20261109024927_minimum_wage.sql` | OK | The seed's date is wrong (`supabase/seed.sql:42`, 2026-01-01), but the seed is local only (plan item 2, closed). Production gets the value from Payroll › Deductions |
| Minimum wage effective 15 days after publication | WO IVA-23 Sec. 7. Read | PAY-24 dated setting | OK | The order gives no date. 2026-10-26 comes from news reports |
| Minimum wage covers every status | WO IVA-23 Sec. 4. Read | `rates.ts:51-56`; `20261121055033_minimum_wage_for_everyone.sql` | OK | Plan item 1 |
| Minimum wage is for 8 hours | WO IVA-23 Sec. 3. Read | `payslip.ts:395` hourly = daily ÷ schedule hours | OK | Part-time hours still can't be modelled |
| Overtime +25%, and +30% on a rest day or holiday | Labor Code Art. 87. Unverified (chanrobles) | `holiday-pay.ts:63-71`: 125, 169, 195, 260, 338% | OK | |
| Night differential, at least 10%, 10 PM to 6 AM | Art. 86. Unverified | `payslip.ts:416-419`; DB check 10-100 (`20261111014237_pay_rules_overtime_late_tax.sql:10`) | OK | Night differential on overtime is 10% of the overtime rate. Field days also get night differential in regular hours |
| Rest day +30%; special day +30% (+50% on a rest day) | Art. 93. Unverified | `holiday-pay.ts:13` | OK | |
| Regular holiday 100% unworked, 200% worked, 260% on a rest day | Art. 94. Unverified | `holiday-pay.ts:13,32-33`; `payslip.ts:373-381` | OK | Includes the absent-before rule and the separated-employee cutoff (PAY-17) |
| 2026 holiday list | Proclamation No. 1006 s. 2025 ([lawphil copy](https://lawphil.net/executive/proc/proc2025/proc_1006_2025.html), read; the Official Gazette is blocked) | `20261024053312_pay_schedule_cutoffs_holidays.sql:132-151` | OK | Every date matches. Eid'l Fitr and Eid'l Adha are missing, but both have passed. The 2027 list isn't loaded |
| Double holiday (two regular holidays on one date) | DOLE handbook. Unverified | Not built | gap (low) | None in 2026 |
| Pay at intervals of no more than 16 days | Art. 103. Unverified | `20261125065845_cutoff_pay_interval.sql:22`; `20261125064433_cutoff_16_day_limits.sql` | OK | Plan item 8 |
| Overtime counts all hours "suffered or permitted" | Omnibus Rules Book III Rule I Sec. 4. Unverified | PAY-11: early or late minutes count only from 30 minutes on | gap (medium) | A 17:29 time out against a 17:00 end pays no overtime. Ask the lawyer |
| 13th month = basic pay ÷ 12, by Dec 24 | PD 851 and its guidelines. Unverified (DOLE 403) | `yearly.ts:11-14`, `payslip.ts:429-437` | gap | Wage differentials are left out of basic pay (PAY-8). Nothing records the payment, and the register is a DRAFT until December's second cutoff is approved, which is after Dec 24 |
| 13th month prorated in final pay | PD 851 guidelines; LA 06-2020. Unverified | `payslip.ts:436-437` | OK | Plan item 4 |
| Service incentive leave, 5 days | Art. 95. Unverified | PAY-9, leave for everyone (`20261121055036_leave_for_everyone.sql`) | OK | More generous than the law (prorated from hire). The 12-month question is open |
| Unused leave paid out at year end and on separation | Rule V Sec. 5; LA 06-2020. Unverified | `payslip.ts:424-427`; PAY-9 | OK | Plan item 4 |
| Maternity, paternity, solo parent, VAWC and special leave for women | RA 11210, 8187, 11861, 9262, 9710. Unverified (Senate 403) | PAY-27, `maternity-pay.ts`, statutory leave migrations of 2026-11-24 | OK | Plan item 5. The allocation pays ₱0 while who pays it is open |
| Final pay within 30 days | LA 06-2020. Unverified (DOLE 403) | `final-cutoff.ts:27-31` | OK | Only a warning when late |
| Certificate of employment within 3 days | LA 06-2020. Unverified | Not built | gap | |
| SSS 15% (5% employee, 10% employer), MSC ₱5,000-35,000, EC ₱10 or ₱30 | [SSS Circular 2024-006](https://www.sss.gov.ph/wp-content/uploads/2024/12/CI-2024-006-Publication.pdf). Earlier (image PDF today) | `20261028144940_contribution_tables.sql:45-54` | OK | Brackets run without gaps to the centavo. No 2026 schedule circular was found on sss.gov.ph |
| SSS remittance due the last day of the next month | [sss.gov.ph Pay Contributions](https://www.sss.gov.ph/pay-contribution/). Read | Remittances record a date (PAY-21) | gap (low) | No due-date check |
| SSS base is all compensation | RA 11199 Sec. 8(f). Unverified | `payslip.ts:470`: gross + wage differential only | gap | Taxable allowances such as drivers' extras (PAY-7) never reach SSS |
| PhilHealth 5%, ₱10,000 floor, ₱100,000 ceiling, split equally | [PA2025-0002](https://www.philhealth.gov.ph/advisories/2025/PA2025-0002.pdf). Earlier. No 2026 premium advisory found (PA2026-0001 is unreadable) | `contribution_tables.sql:56-62`; `payslip.ts:167,471` | OK (2026 unverified) | The ×26 factor is unverified. DOLE's 6-day month is 313 ÷ 12 = 26.08 |
| Pag-IBIG 1% or 2% employee, 2% employer, ₱10,000 fund salary | HDMF Circular 460. Unverified (only DBM Circular Letter 2024-2 seen earlier) | `contribution_tables.sql:63-68` | OK (unverified) | |
| Employer remits shares it couldn't deduct | RA 11199 Sec. 19. Unverified | `contributions.ts:65-79` "Paid by employer"; Contributions only payslip (`payslip.ts:274`) | OK | Plan item 6 |
| Semi-monthly withholding table (2023) | RR 11-2018 Annex E. Earlier (an image) | `20261028151836_withholding_tax.sql` | OK | |
| Annual table (2023) | [RR 11-2018](https://bir-cdn.bir.gov.ph/local/pdf/RR%20No.%2011-2018.pdf) Sec. 2.79(B)(5). Read | `20261111071538_annual_tax_table.sql:77-85` | OK | Matches row for row |
| Tax withheld from every employee | RR 11-2018 Sec. 2.83.1. Read | `payslip.ts:485-493` | OK | Plan item 1 |
| MWE: minimum wage, holiday, overtime and night differential exempt; other taxable income taxed by the table | RR 11-2018 Sec. 2.78.1(B)(13). Read | `payslip.ts:481-489`; tests at `payslip.test.ts:775-815` | OK | Plan item 3 |
| 13th month and other benefits exempt up to ₱90,000 | RR 11-2018 Sec. 2.78.1(B)(11). Read. No change found for 2026 (₱150,000 bills are still pending) | `yearly.ts:30-37` | gap | Only the 13th month counts toward the cap. "Other benefits" (bonuses, de minimis over their ceilings, leave days over the limit) are either fully taxed (ticked) or never taxed (unticked) |
| De minimis: monetized unused vacation leave | **RR 29-2025** ([BIR digest](https://bir-cdn.bir.gov.ph/BIR/pdf/RR%20No.%2029-2025%20digest%20FINAL.pdf)), effective 2026: **12 days**. Read | `payslip.ts:162` `NON_TAXABLE_UNUSED_LEAVE_DAYS = 10`; `yearly.ts:289`; `pdf/reports.tsx:368`; PAY-9; Help `help/payroll/deductions/page.tsx:196` | **wrong** | Low money risk today: the annual leave balance is 5 days, so payouts rarely pass 10 |
| Other de minimis ceilings (rice ₱2,500 a month, uniform ₱8,000 a year, medical ₱12,000 a year, laundry ₱400, gifts ₱6,000, CBA ₱12,000) | RR 29-2025. Read | Not checked: the Taxable tick is free | gap | |
| Year-end adjustment; deficiency from last pay; employer liable for the rest | RR 11-2018 Sec. 2.79(B)(5), Step 4. Read | `payslip.ts:494-507` | OK | PAY-23 |
| 2316 by Jan 31, or on the last pay day for a leaver; MWE boxes | RR 11-2018 Sec. 2.83.1. Read | `yearly.ts:244-293`; leaver's worksheet (PAY-21) | OK (worksheet only) | No official form or DAT file |
| 2316 duplicates and the Annex F list to BIR by Feb 28 | RR 11-2018 Sec. 2.83.1. Read | Not built | gap | |
| 1604-C and alphalist; 1601-C monthly | RR 11-2018 (names 1604-C); deadlines from BIR calendars. Unverified | Not built | gap | |
| Payroll records kept 3 years; 2316 employer copy 10 years | Rule X Sec. 12 (unverified); RR 11-2018 Sec. 2.83.1 (read) | Never deleted: ADR 0006, `payslips_rules` | OK | |
| Personal data security | RA 10173 Sec. 11, 20; NPC Circular 16-03. Unverified (privacy.gov.ph 403) | RLS, two-factor sign-in; audit log deferred (REC-4) | gap | See section 4 |

## 2. Gaps and wrong values, ranked by risk to real pay

1. **No mid-year opening figures.** This was earlier research item 2 and open question 2, and it was never planned. If go-live comes before 2027-01-01, the 13th month (PD 851), the year-end annualization and the 2316 (RR 11-2018 Sec. 2.79, 2.83.1) count only the months in the system. **Fix:** go live on 2027-01-01, or add opening year-to-date figures per employee (basic pay, taxable pay, tax withheld, leave used) next to the previous-employer fields, which `yearEnd.previous` and `yearTaxablePay` already read.
2. **Untaxed "other benefits" never count toward the ₱90,000 cap** (`yearly.ts:234-237`). A ₱20,000 bonus left unticked is never taxed, and one ticked Taxable is taxed in full even under the cap. **Fix:** add a "benefit" kind of adjustment that counts toward the cap, so the year-end adjustment taxes only the year's excess.
3. **Wage differentials and back pay for missed days are left out of 13th-month basic pay** (`yearly.ts:11-14`, PAY-8). PD 851 counts basic salary earned. A wage differential is basic pay paid late. **Fix:** add `wage_differential` adjustments (and back-pay corrections, once they have a kind) to `basicPay`, and confirm with the accountant.
4. **Taxable allowances never reach SSS** (`payslip.ts:470`). A driver paid ₱3,000 a month in trip pay pays SSS on less than his real pay. Whether it is pay or a reimbursement is the PAY-7 open question. **Fix:** once the accountant decides, add the taxable adjustments of the kind that is pay to `pay`.
5. **Overtime under the 30-minute cut-off isn't counted** (PAY-11). Up to 29 minutes a day before or after the schedule goes unpaid. **Fix:** ask the lawyer. The safe choice counts every minute past the schedule and leaves the decision to the Attendance Approve step.
6. **The unused leave de minimis is 10 days. RR 29-2025 makes it 12** (`payslip.ts:162`). **Fix:** make the limit a dated setting (12 from 2026-01-06), and update PAY-9, the Help page, the 2316 label (`pdf/reports.tsx:368`) and the tests (`payslip.test.ts:618`, `yearly.test.ts:94`). The excess days should also count toward the ₱90,000 cap (gap 2), not go straight into taxable pay (`payslip.ts:427`).
7. **The 13th month has no paid-by-Dec-24 record.** The register stays DRAFT until December's second cutoff is approved (PAY-10). **Fix:** record the payment date, and let the 13th-month register close on the cutoffs up to Dec 15, with the rest paid as an adjustment, as PAY-10 already allows.
8. **De minimis ceilings aren't checked** (RR 29-2025). **Fix:** add de minimis kinds with their ceilings, and tax only the excess, within the ₱90,000 cap.
9. **PhilHealth ×26** is unverified against a PhilHealth rule (PAY-4). The accountant is to confirm it.

## 3. Rates that changed since the earlier research

| Item | Earlier research | Now | Source |
|---|---|---|---|
| Unused vacation leave de minimis | `payroll-compliance` already flagged 12 days; `dole-bir-compliance` research said 10 | **12 days a year** from 2026 | RR 29-2025 digest (BIR), read |
| Rice subsidy | ₱2,000 a month | **₱2,500** | RR 29-2025, read |
| Uniform and clothing | ₱6,000 (dole-bir) or ₱7,000 (RR 4-2025) | **₱8,000 a year** | RR 29-2025, read |
| Actual medical assistance | ₱10,000 | **₱12,000 a year** | RR 29-2025, read |
| Laundry | ₱300 | **₱400 a month** | RR 29-2025, read |
| Medical cash allowance to dependants | ₱250 a month | **₱333 a month** (₱2,000 a semester) | RR 29-2025, read |
| Achievement awards; CBA and productivity | ₱10,000 | **₱12,000 a year** each | RR 29-2025, read |
| Minimum wage, office area | ₱645, unconfirmed (payroll-compliance) | **₱645 confirmed** from the order's own table | WO IVA-23, read |
| SSS, PhilHealth, Pag-IBIG, TRAIN tables, ₱90,000 cap | — | No change found for 2026 | sss.gov.ph search; PhilHealth 2026 unverified |

## 4. Completeness of the two folders

`plan.md` marks items 1 to 10 done (item 2 closed). Ticket 9 (`09-field-staff-attendance.md`) has `Status: ... Done 2026-11-26`, and its tickets are in `.scratch/field-staff-attendance/issues/`. No `issues/` folder exists under `dole-bir-compliance/`. Plan item 1 asked for changes in `payslip.ts` and `cutoff-payroll.ts`; the others' files were removed when they were done.

| Plan item | Code | Tests | Verdict |
|---|---|---|---|
| 1 Everyone covered | `payslip.ts:88,836` (`notCovered` legacy only); migrations `20261121055033`, `20261121055036`, `20261121054531` | `payslip.test.ts:737` | Done |
| 3 MWE extras taxed | `payslip.ts:481-489`; `yearly.ts:263-279` | `payslip.test.ts:746-815` | Done |
| 4 Final pay | `final-cutoff.ts`; `payslip.ts:137-155,436`; migrations of 2026-11-24 | `final-cutoff.test.ts`, `payslip.test.ts` | Done. The certificate of employment isn't built (not in the plan) |
| 5 Statutory leave | PAY-27; `maternity-pay.ts`; 13 migrations | `maternity-pay.test.ts`, `personal-details.test.ts` | Done. 3 open questions |
| 6 Employer shares | `contributions.ts:65-79`; `payslip.ts:274-278` | `contributions.test.ts` | Done |
| 7 Overtime and night differential | `20261125012352_overtime_outside_the_schedule.sql`, `20261125013519_overtime_past_midnight.sql`; `payslip.ts:396-419` | `attendance-requests.test.ts`, `payslip.test.ts` | Done. The 30-minute cut-off stays (gap 5) |
| 8 Pay interval | `20261125064433`, `20261125065845`, `20261125071316` | pgTAP (not run today) | Done in the database. Unit tests don't cover it |
| 9 Field staff | `20261126*` migrations; `payslip.ts:338-354` | `attendance.test.ts`, `payslip.test.ts` | Done |
| 10 Departments and designations | `20261125064257`, `20261125074639` | pgTAP | Done |

**Not carried over from the earlier research** (`.scratch/payroll-compliance/research.md`), so missing although "every item is done":

- Mid-year opening figures (earlier item 2). **Not built, not decided.**
- De minimis 12 days, and the excess counted toward the ₱90,000 cap (earlier item 6). **Not built.**
- 2027 holidays, Proclamation No. 1427 (earlier item 11). **Not loaded.** It's needed before the first January 2027 cutoff.
- Eid'l Fitr and Eid'l Adha 2026. Not loaded, but both dates have passed.
- SSS and Pag-IBIG loan amortization deductions (earlier section 3). **Not built.** SSS Circular 2026-003 makes the employer collect emergency loan amortizations through payroll (seen in sss.gov.ph search results; not opened).
- Written authorization for cash advances (Art. 113; Rule VIII Sec. 13). **Not built.**
- The `dole-bir-compliance` research's own loopholes 3 (unticked adjustments) and 12 (13th month on corrections). **Still open**: gaps 2, 3 and 8.
- The stale comment in `contributions.ts:4-6` and the stale PAY-12 sentence "Holidays are paid as ordinary days for now" (`payroll-1.md:22`). **Still there.**

## 5. New issues from these changes

- **Docs out of step with the code:**
  - `src/lib/contributions.ts:4-6` says contributions are "taken once a month, on the second cutoff". The split is in `payslip.ts:574-585`.
  - PAY-12 (`documentation/requirements/payroll-1.md:22`) says "Holidays are paid as ordinary days for now"; PAY-17 pays DOLE premiums.
  - The PAY-4 open question in `open-questions.md:10` is answered ("built 2026-11-24") but still listed as open.
  - The header comment in `payslip.ts:39-41` says "none for a minimum wage earner". Since plan item 3, their extras are taxed.
  - The minimum wage triggers in `20261109024927_minimum_wage.sql` checked regulars only. `20261121055033_minimum_wage_for_everyone.sql` replaces both functions and drops the regulars-only trigger, so that's resolved.
- **Rules that clash:** PAY-9 gives everyone leave from the hire month. Art. 95 grants SIL after 12 months of service. That's fine as a benefit, but the 2316 and the de minimis treat it all as vacation leave (open question PAY-9).
- **Missing tests:** the pay interval limits (plan item 8) have no unit test, only pgTAP. No test covers a 12-day payout. No test checks that a Contributions only payslip reaches the remittance list (`contributions.test.ts` covers the figures only).
- **Money as JS numbers:** `employees/actions.ts:158,230`, `deduction-actions.ts:60` and `personal-actions.ts:148-149` send `peso(...).toNumber()` to the database. The values are rounded to the centavo first, so it's safe in practice, but it breaks the Money rule. `payslips/[employeeId]/page.tsx:124` formats with `Number(a.amount).toFixed(2)`.

## 6. High-risk issues, security first

1. **Government IDs and personal data are readable by Attendance View and Payroll View** (high, privacy). The policy "view with employees.view" on `public.employees` (`20261125081627_attendance_module.sql:65-68`) grants whole rows to Employees View, Payroll View **or Attendance View**. The rows include `sss_no`, `philhealth_no`, `pagibig_no`, `tin` (`20261024051228_employee_ids_and_daily_rates.sql:11`), `home_address` and `birth_date` (`20261112013029`). A supervisor with Attendance View can read them all through the Supabase API, even though no page shows them. RA 10173 Sec. 11 (proportionality) is unverified. **Fix:** move the IDs, address and birth date into a table read only with Employees View or Payroll Approve, or give attendance a view with column grants.
2. **Payroll Approve can save any payslip amounts** (high, integrity). `approve_cutoff` stores the JSON it's given (`run-actions.ts:97`, an acknowledged `shortcut:`). `payslips_rules` (`20261029035930_payroll_history_guards.sql`) only checks that the cutoff is In review. Safe only while Approve stays with the Super Admin (SYS-10 is still open).
3. **No maker-checker and no self-pay guard on pay** (high). The attendance own-record guard (`20261126014448_no_own_attendance.sql`) covers `attendance_days` only. An admin linked to an employee, with Payroll Edit, can add adjustments or cash advances or raise the rate on **their own** record, and approve it with Approve. **Fix:** extend `own_employee_id()` checks to `adjustments`, `cash_advances`, `employee_rates`, `leave_entitlements` and `previous_employer_pay`, and refuse approving a cutoff whose own payslip changed since the approver's last edit, or require a second approver.
4. **No audit log** (REC-4 deferred). Changes to the minimum wage, contribution tables, withholding tables, rates and the Taxable tick record only `created_by` and `updated_at`. `minimum_wages` has no guard trigger at all: Payroll Edit can change a past amount or archive it (`20261109024927_minimum_wage.sql:20-33`). Saved payslips are protected; open cutoffs aren't.
5. **Secret-key client outside `requireSuperAdmin()`**: `src/app/iclock/[...path]/route.ts:62` (the face terminal). It's guarded by a serial and an IP allow-list (`terminal.ts:29-30`), and the RPC is limited to `service_role`. That's deliberate and documented (ATT-2), but it departs from the CLAUDE.md rule. If `TERMINAL_IPS` is unset, `listed` refuses every request, which is the safe default. `users/data.ts:11` runs only behind `me.isSuperAdmin` in its callers (`users/page.tsx:49`, `users/[id]/page.tsx:72`). It doesn't call `requireSuperAdmin()` itself.
6. **Locks and deletes:**
   - Every one of the 38 tables has RLS (checked in the migrations).
   - Delete is revoked on every payroll table. It isn't revoked on `admin_accounts` (guarded by a trigger), `permission_grants`, `role_permissions` or the maintenance tables.
   - A locked cutoff never changes (`cutoff_status_rules`). A saved payslip can't change (`payslips_rules`). Adjustments need an open cutoff and can't be edited (`adjustment_needs_open_cutoff`). This matches ADR 0006.
7. **Server Actions:** `approveCutoff`, `sendForReview` and `lockCutoff` take a raw `cutoffId` without zod. RLS and the status trigger still decide, so the risk is low. Adjustments, cutoffs and holidays go through `typedValues` and zod.
8. **Logs:** only `iclock` logs a database error message, with no personal data. No IDs were found in URLs. TINs appear in the 2316 and remittance PDFs and CSVs, which the forms require (behind Payroll Export).
9. **RA 10173 duties not covered** (unverified, privacy.gov.ph 403): a privacy notice to employees, a named Data Protection Officer, breach notice to the NPC within 72 hours (NPC Circular 16-03), NPC registration if thresholds apply (NPC Circular 2022-04), the deferred audit log, and protection for sensitive fields (REC-3). The confidential leave records follow RA 9262 Sec. 44 well.

## 7. What the law requires that isn't built, ranked by legal exposure

| Rank | Item | Source | State |
|---|---|---|---|
| 1 | Year-to-date opening figures for a 2026 go-live | PD 851; RR 11-2018 Sec. 2.79, 2.83.1 (read) | Not built, not decided |
| 2 | BIR 1601-C monthly return figures | NIRC Sec. 58; RR 2-98 (unverified) | Not built |
| 3 | BIR 1604-C and alphalist; 2316 duplicates and Annex F by Feb 28 | RR 11-2018 Sec. 2.83.1 (read) | Not built; 2316 worksheets only |
| 4 | SSS and Pag-IBIG loan amortization deductions | SSS Circular 2026-003 (search only); RA 9679 (unverified) | Not built; only as untracked adjustments |
| 5 | Agency upload files: SSS contribution list (R-3, now through the portal), PhilHealth RF-1, Pag-IBIG MCRF; R-5 is the old payment return | Agency portals (unverified) | CSV and PDF lists only (PAY-22 open) |
| 6 | 13th month paid by Dec 24, with a record | PD 851 (unverified) | Computed; payment not recorded |
| 7 | Certificate of employment within 3 days | LA 06-2020 (unverified) | Not built |
| 8 | Written authorization for deductions and cash advances | Art. 113; Rule VIII Sec. 13 (unverified) | Not built |
| 9 | De minimis ceilings and the ₱90,000 cap for other benefits | RR 29-2025; RR 11-2018 (read) | Not built |
| 10 | Separation and retirement pay calculators | Art. 298-299; RA 7641 (unverified) | A reminder only (`payslip.ts:151-154`) |
| 11 | Remittance due dates and late penalties | sss.gov.ph (read: last day of the next month) | Not tracked |
| 12 | Double holiday rates | DOLE handbook (unverified) | Not built; none in 2026 |

Built and in line: final pay within 30 days (with a warning), the payslip contents (Rule X Sec. 6, unverified), records never deleted, SIL, and maternity, paternity, solo parent, VAWC and special leave for women. "Labor Code Art. 109" in the brief is the solidary liability article. Record keeping is in Book III Rule X Sec. 11-12 of the Omnibus Rules.

## 8. Loopholes

1. **Self-pay and self-approval.** An admin linked to an employee can add an adjustment or raise their own rate with Payroll Edit, then approve it. Only attendance is guarded (section 6.3).
2. **Forged payslips at approval.** A Payroll Approve holder can call `approve_cutoff` with any amounts (section 6.2).
3. **The Taxable tick.** Unticking a taxable allowance removes it from tax and from the ₱90,000 cap. Nothing checks it against the de minimis ceilings (gaps 2 and 8).
4. **Minimum wage edits.** `minimum_wages` can be changed or archived after the fact, with no guard and no trail. A lower or backdated minimum changes who counts as an MWE in open cutoffs.
5. **Overtime cut-off.** 29 minutes a day before or after the schedule pays nothing (gap 5).
6. **Mid-cutoff hire.** PhilHealth uses the full daily rate × 26 for the month whatever the hire date. That's probably right, but the accountant hasn't confirmed it (`open-questions.md:11` covers the leaver side). Holidays before the hire date are correctly unpaid (`payslip.ts:121`).
7. **Two cutoffs and caps.** Pag-IBIG takes ₱200 on the first cutoff and gives back any excess at month end. SSS takes half on the first cutoff and the rest at month end. A capped employee never pays more than the month's cap. That's OK.
8. **Holiday on a rest day, and shifts past midnight.** Priced by the calendar date of each minute (`payslip.ts:340-354`, PAY-11, PAY-17), including the day after the cutoff (`dayAfter`). That's OK and tested.
9. **Rounding.** The hourly rate is rounded to the centavo first (₱645 ÷ 8 = ₱80.63). Overtime overpays slightly, which is lawful. A full 8 hours of late deducts ₱645.04, 4 centavos more than the day. That's minor and only possible in theory.
10. **Contributions during maternity leave.** Her days pay ₱0 and the benefit is an adjustment outside the contribution base. A month fully on maternity leave owes no SSS, PhilHealth or Pag-IBIG. Whether contributions continue is an open question (`open-questions.md:17`).
11. **Late final pay.** Past 30 days is a warning, not a blocker (`final-cutoff.ts:30`).
12. **Unused SIL before 12 months of service.** It's paid out in cash from the hire month. That's generous, and the de minimis treats it as vacation leave.

**Open rules, not bugs:**

- **PAY-7** (drivers' extras) is built as adjustments ticked Taxable. Whether they're pay (and so in the SSS base) is still the accountant's call.
- **PAY-23** (the year-end adjustment) is built for December and final pay. The ₱90,000 cap for other benefits and the 12-day de minimis are still open (gaps 2 and 6).

## 9. Test results

- `npm test`: **37 files, 591 tests, all passed** (Vitest 5.0.5, 4.15 s).
- `npm run test:db`: **not run**. Docker Desktop wasn't running ("failed to connect to the docker API"), so the local Supabase database wasn't up. Nothing was started.
- The typecheck, lint and build weren't run. Nothing was changed.

## 10. What was not checked

- **The DOLE texts** (LA 06-2020, the holiday pay advisories, the PD 851 guidelines, the handbook). dole.gov.ph returned 403.
- **Agency texts that were images or not found:** the SSS Circular 2024-006 text (an image today), any 2026 PhilHealth premium advisory, and HDMF Circular 460.
- **Other sources:** the statutes on the Senate site, the NPC circulars, the 1601-C and 1604-C deadlines, and Proclamation No. 1427 (2027 holidays).
- **The database guards,** because pgTAP didn't run: the 16-day pay interval and field-day overtime.
- **Pages and code:** the payroll pages in a browser, `cutoff-payroll.ts` line by line, the PDF layouts, and the Help pages other than the one cited.
- **Live data:** whether production has the minimum wage entered with the right date.
