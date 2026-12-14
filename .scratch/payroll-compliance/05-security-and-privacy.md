# 5. Security and privacy

| | |
|---|---|
| Priority | High before a second person gets Payroll Edit or Approve (SYS-10, ACC-9); medium while the Super Admin does both |
| Size | Medium: two database guards, one recompute on approval, a change log |
| Depends on | Nothing. REC-4 (audit log scope) is deferred and gets decided here |
| Status | Needs grilling: `/grill-with-docs .scratch/payroll-compliance/05-security-and-privacy.md` |

From [research.md](research.md) 2.7 and 2.8 and `payroll-check.md` (removed; in git at `1605e27`) sections 6 and 8.

**Settled, don't reopen** (Super Admin, 2026-11-26): Attendance View and Payroll View can read every employee's government IDs, home address and birth date through the `employees` policy (`20261125081627_attendance_module.sql:65-68`). Accepted, because only 3 or 4 people will hold these permissions. Two-step sign-in protects their accounts.

**Works today** (checked 2026-11-26): RLS on all 38 tables with `has_permission`; delete revoked on every payroll table; a locked cutoff never changes and a saved payslip can't change (ADR 0006); adjustments need an open cutoff and can't be edited; nobody can enter or decide their own attendance (`20261126014448_no_own_attendance.sql`); Confidential leave stays confidential (RA 9262 Sec. 44); Google sign-in with an authenticator code (ADR 0005).

## 5.1 Approval saves whatever amounts it's sent

**Risk.** `approve_cutoff(p_cutoff_id, p_payslips jsonb)` (`supabase/migrations/20261111035224_atomic_payroll_and_attendance.sql:1`) saves the payslips the browser sends. The server works them out in `run-actions.ts` first, but the database function trusts any caller with Payroll Approve. `payslips_rules` only checks that the cutoff is In review. The code says so: a `shortcut:` at `src/app/(app)/payroll/run-actions.ts:97`.

**Example.** Juan has Payroll Approve. His payslip says ₱8,000 net. He calls `approve_cutoff` from the browser's developer tools with ₱18,000. The database saves ₱18,000, and the payslip PDF, the register, the bank file and the reports all show it.

**Fix options.**

- A. Keep Approve on the Super Admin only (today). No code. Breaks the day someone else needs it.
- B. Make `approve_cutoff` callable only by the server: revoke it from `authenticated`, and call it with the secret-key client after checking `has_permission('payroll', 'approve')` for the signed-in admin. The browser can no longer send amounts. Smallest change.
- C. Recompute in the database. The payslip math is in TypeScript (`src/lib/payslip.ts`), so this means duplicating it in SQL. Large.
- D. Save a hash of what the server worked out when the cutoff goes In review, and refuse an approval that doesn't match. Medium; still needs a trusted server step.

Recommended: B. It keeps one copy of the math, and the browser never holds the amounts it approves.

## 5.2 No guard against paying yourself

**Risk.** The own-record guard covers attendance only. An admin linked to an employee record can, with Payroll Edit, add an adjustment, a cash advance, a rate change, leave entitlements or previous-employer pay on **their own** employee record, and approve the cutoff with Payroll Approve.

**Example.** The office manager is also an employee and holds Payroll Edit and Approve. She adds a ₱5,000 "allowance" adjustment to herself and approves the cutoff. Nothing stops or flags it.

**Fix (proposed).** Extend `own_employee_id()` checks, as attendance does, to `adjustments`, `cash_advances`, `employee_rates`, `leave_entitlements` and `previous_employer_pay`: refuse insert and update on your own record. For approval: refuse approving a cutoff that has your own payslip with an adjustment or rate change you entered, or warn and require a second approver. The Super Admin may need an exception (ACC-9: who is the second Super Admin?).

**Files.** A migration with the guards and a pgTAP test, `explainDbError` `KNOWN_ERRORS` entries in each action, ACC and PAY requirements.

## 5.3 No change log; the minimum wage can be changed after the fact

**Risk.** No audit log (REC-4 deferred). Rows record `created_by` and `updated_at`, but not what changed. `minimum_wages` has only a touch trigger: Payroll Edit can change a past amount or archive it (`supabase/migrations/20261109024927_minimum_wage.sql:20-33`). A lower or backdated minimum changes who counts as a minimum wage earner on open cutoffs, so their tax changes.

**Example.** Someone lowers the minimum wage dated 2027-01-01 from ₱645 to ₱600. Everyone paid ₱601 to ₱645 stops being a minimum wage earner on the open cutoff, and tax is withheld from them. Nobody can tell who changed it or when.

**Fix (proposed).**

- A guard trigger on `minimum_wages`, as on the contribution and withholding tables: a row in force on a locked or approved cutoff can't change or be archived. Add a new dated row instead.
- A change log for the tables that change pay: rates, minimum wages, contribution and withholding tables, adjustments and the Taxable tick, cash advances, payroll settings. Who, when, old value, new value. One `audit_log` table written by triggers, readable by the Super Admin only. This settles REC-4's scope.

## 5.4 The face terminal uses the secret key

**Risk, low.** `src/app/iclock/[...path]/route.ts:62` uses the secret-key client without `requireSuperAdmin()`, because the terminal can't sign in. Guarded by the terminal's serial and an IP allow-list (`terminal.ts:29-30`); every request is refused when `TERMINAL_IPS` is unset; the RPC it calls is limited to `service_role`. Deliberate (ATT-2).

**Example.** Someone at home sends a fake "Pedro timed in at 07:30": refused, the IP isn't listed. Someone on the office network who learned the serial could send one: accepted.

**Fix (optional).** Keep it. Optionally note it in CLAUDE.md's access rule as the one allowed exception, and check whether the terminal can use HTTPS (ATT-2, open).

## 5.5 Data Privacy Act duties outside the app

**Rule.** RA 10173 Sec. 11 and 20 and NPC Circular 16-03 (unverified: privacy.gov.ph 403): a privacy notice to employees saying what's kept and why; a named Data Protection Officer; reasonable security; breach notice to the NPC and the people affected within 72 hours of knowing; NPC registration if the company meets the thresholds (NPC Circular 2022-04, for example 250 or more employees, or sensitive personal information of 1,000 or more people). Government IDs are sensitive personal information (Sec. 3(l)).

**Today.** Outside the app. SYS-9 keeps real data off the laptop. Field-level protection (REC-3) is deferred.

**Fix.** Company paperwork, not code: name the DPO, write the privacy notice, write down the breach steps. The app's part is the change log (5.3), which helps show what was accessed or changed after a breach.

## Questions for the grill

1. **Who will hold Payroll Edit and Approve after go-live?** Decides how urgent 5.1 and 5.2 are. Recommended: build 5.1 B and 5.2 before anyone but the Super Admin gets Approve.
2. **5.1: B, C or D?** Recommended: B.
3. **5.2: refuse, or warn and require a second approver?** Recommended: refuse edits on your own record; the Super Admin's own pay is entered by another admin.
4. **5.3: which tables go in the change log, and who reads it?** Recommended: the pay tables above, read by the Super Admin only.
5. **5.4: keep as is?** Recommended: yes, and write the exception into the access rule.
6. **5.5: who is the DPO?** Recommended: the Super Admin, until the company names someone.

## Docs to update when built

ACC and PAY requirements, REC-3 and REC-4 in open-questions.md, ADR 0001 (if 5.1 B changes who calls the function), `documentation/architecture/` database access and triggers files, CLAUDE.md's access rule (only if 5.1 B or 5.4 changes the secret-key rule), GO-LIVE.md (the DPO and privacy notice as go-live tasks).
