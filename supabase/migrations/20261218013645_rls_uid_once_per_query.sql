-- Clear the performance advisor's warnings (security week, ticket 12), so CI
-- can fail on them. Who can do what doesn't change.
--
-- 1. Every policy calls auth.uid() inside (select ...), as 20261027133650 did
--    for has_permission. Postgres then works it out once per query instead of
--    once per row. The expressions are otherwise exactly as before.
-- 2. report_downloads had two permissive insert policies. They become one.
--    Permissive policies combine with OR, so the merged policy allows the same
--    rows: payroll.export, or an employee record with employees.view and
--    payroll.view. The name is short because Postgres cuts names at 63 bytes.

alter policy "add with payroll.edit" on public.adjustments
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = (select auth.uid()))));
alter policy "view own or with users.view" on public.admin_accounts
  using (((user_id = (select auth.uid())) OR (select public.has_permission('users', 'view'))));
alter policy "add own" on public.admin_preferences
  with check ((user_id = (select auth.uid())));
alter policy "change own" on public.admin_preferences
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));
alter policy "view own" on public.admin_preferences
  using ((user_id = (select auth.uid())));
alter policy "add with attendance.create" on public.attendance_days
  with check (((select public.has_permission('attendance', 'create')) AND (entered_by = (select auth.uid()))));
alter policy "add with payroll.create" on public.cash_advances
  with check (((select public.has_permission('payroll', 'create')) AND (entered_by = (select auth.uid()))));
alter policy "add with payroll.edit" on public.contribution_tables
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = (select auth.uid()))));
alter policy "add with payroll.create" on public.cutoffs
  with check (((select public.has_permission('payroll', 'create')) AND (created_by = (select auth.uid())) AND (status = 'open'::cutoff_status)));
alter policy "add with payroll.edit" on public.employee_pay_basis
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = (select auth.uid()))));
alter policy "add with payroll.edit" on public.employee_rates
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = (select auth.uid()))));
alter policy "add with payroll.edit" on public.government_loans
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = (select auth.uid()))));
alter policy "add with payroll.edit" on public.leave_entitlements
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = (select auth.uid()))));
alter policy "add with payroll.edit" on public.minimum_wages
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = (select auth.uid()))));
alter policy "add with attendance.create" on public.overtime
  with check (((select public.has_permission('attendance', 'create')) AND (requested_by = (select auth.uid()))));
alter policy "view own or with users.view" on public.permission_grants
  using (((user_id = (select auth.uid())) OR (select public.has_permission('users', 'view'))));
alter policy "add with payroll.edit" on public.previous_employer_pay
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = (select auth.uid()))));
alter policy "add with payroll.edit" on public.withholding_tables
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = (select auth.uid()))));

drop policy "add with payroll.export" on public.report_downloads;
drop policy "add an employee record with employees.view and payroll.view" on public.report_downloads;
create policy "add with payroll.export, or an employee record"
  on public.report_downloads for insert to authenticated
  with check (
    (select public.has_permission('payroll', 'export'))
    or (report::text = 'employee_record'
        and (select public.has_permission('employees', 'view'))
        and (select public.has_permission('payroll', 'view')))
  );
