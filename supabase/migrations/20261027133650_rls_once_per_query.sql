-- Speed (speed spec, ticket 03). Who can do what doesn't change.
--
-- 1. Every policy calls has_permission inside (select ...). Postgres then runs
--    it once per query instead of once per row: a cutoff's 1,650 attendance
--    rows used to mean 1,650 permission checks. The expressions are otherwise
--    exactly as before.
-- 2. An index for reading live attendance by date, which every cutoff page,
--    Fill in present days and the CSV import do. Overtime has too few rows to
--    need one yet.

create index attendance_days_live_by_date on public.attendance_days (work_date) where archived_at is null;

alter policy "add with payroll.edit" on public.adjustments
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = auth.uid())));
alter policy "archive with payroll.edit" on public.adjustments
  using ((select public.has_permission('payroll', 'edit')));
alter policy "view with payroll.view" on public.adjustments
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with users.create" on public.admin_accounts
  with check ((select public.has_permission('users', 'create')));
alter policy "change with users.edit or archive" on public.admin_accounts
  using (((select public.has_permission('users', 'edit')) OR (select public.has_permission('users', 'delete'))));
alter policy "view own or with users.view" on public.admin_accounts
  using (((user_id = auth.uid()) OR (select public.has_permission('users', 'view'))));
alter policy "add with payroll.create" on public.attendance_days
  with check (((select public.has_permission('payroll', 'create')) AND (entered_by = auth.uid())));
alter policy "change with payroll.edit or archive" on public.attendance_days
  using (((select public.has_permission('payroll', 'edit')) OR (select public.has_permission('payroll', 'delete'))));
alter policy "view with payroll.view" on public.attendance_days
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with payroll.create" on public.cash_advances
  with check (((select public.has_permission('payroll', 'create')) AND (entered_by = auth.uid())));
alter policy "change with payroll.edit or archive" on public.cash_advances
  using (((select public.has_permission('payroll', 'edit')) OR (select public.has_permission('payroll', 'delete'))));
alter policy "view with payroll.view" on public.cash_advances
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with payroll.edit" on public.contribution_rates
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = auth.uid())));
alter policy "archive with payroll.edit" on public.contribution_rates
  using ((select public.has_permission('payroll', 'edit')));
alter policy "view with payroll.view" on public.contribution_rates
  using ((select public.has_permission('payroll', 'view')));
alter policy "view with payroll.view" on public.cutoff_events
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with payroll.create" on public.cutoffs
  with check (((select public.has_permission('payroll', 'create')) AND (created_by = auth.uid()) AND (status = 'open'::cutoff_status)));
alter policy "change with payroll.edit or archive" on public.cutoffs
  using (((select public.has_permission('payroll', 'edit')) OR (select public.has_permission('payroll', 'delete'))));
alter policy "view with payroll.view" on public.cutoffs
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with payroll.edit" on public.department_rates
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = auth.uid())));
alter policy "archive with payroll.edit" on public.department_rates
  using ((select public.has_permission('payroll', 'edit')));
alter policy "view with payroll.view" on public.department_rates
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with employees.create" on public.departments
  with check ((select public.has_permission('employees', 'create')));
alter policy "change with employees.edit or archive" on public.departments
  using (((select public.has_permission('employees', 'edit')) OR (select public.has_permission('employees', 'delete'))));
alter policy "view with employees.view" on public.departments
  using ((select public.has_permission('employees', 'view')));
alter policy "add with payroll.edit" on public.employee_rates
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = auth.uid())));
alter policy "archive with payroll.edit" on public.employee_rates
  using ((select public.has_permission('payroll', 'edit')));
alter policy "view with payroll.view" on public.employee_rates
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with employees.create" on public.employees
  with check ((select public.has_permission('employees', 'create')));
alter policy "change with employees.edit or archive" on public.employees
  using (((select public.has_permission('employees', 'edit')) OR (select public.has_permission('employees', 'delete'))));
alter policy "view with employees.view" on public.employees
  using ((select public.has_permission('employees', 'view')));
alter policy "add with payroll.edit" on public.holidays
  with check ((select public.has_permission('payroll', 'edit')));
alter policy "change with payroll.edit or archive" on public.holidays
  using (((select public.has_permission('payroll', 'edit')) OR (select public.has_permission('payroll', 'delete'))));
alter policy "view with payroll.view" on public.holidays
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with payroll.edit" on public.leave_entitlements
  with check (((select public.has_permission('payroll', 'edit')) AND (created_by = auth.uid())));
alter policy "archive with payroll.edit" on public.leave_entitlements
  using ((select public.has_permission('payroll', 'edit')));
alter policy "view with payroll.view" on public.leave_entitlements
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with payroll.create" on public.overtime
  with check (((select public.has_permission('payroll', 'create')) AND (requested_by = auth.uid())));
alter policy "change with payroll.edit or approve" on public.overtime
  using (((select public.has_permission('payroll', 'edit')) OR (select public.has_permission('payroll', 'approve'))));
alter policy "view with payroll.view" on public.overtime
  using ((select public.has_permission('payroll', 'view')));
alter policy "change with payroll.edit" on public.payroll_settings
  using ((select public.has_permission('payroll', 'edit')));
alter policy "view with payroll.view" on public.payroll_settings
  using ((select public.has_permission('payroll', 'view')));
alter policy "archive with payroll.approve" on public.payslips
  using ((select public.has_permission('payroll', 'approve')));
alter policy "save with payroll.approve" on public.payslips
  with check (((select public.has_permission('payroll', 'approve')) AND (saved_by = auth.uid())));
alter policy "view with payroll.view" on public.payslips
  using ((select public.has_permission('payroll', 'view')));
alter policy "add with users.edit" on public.permission_grants
  with check ((select public.has_permission('users', 'edit')));
alter policy "change with users.edit or archive" on public.permission_grants
  using (((select public.has_permission('users', 'edit')) OR (select public.has_permission('users', 'delete'))));
alter policy "view own or with users.view" on public.permission_grants
  using (((user_id = auth.uid()) OR (select public.has_permission('users', 'view'))));
alter policy "add with users.edit" on public.role_permissions
  with check ((select public.has_permission('users', 'edit')));
alter policy "remove with users.edit" on public.role_permissions
  using ((select public.has_permission('users', 'edit')));
alter policy "view with users.view" on public.role_permissions
  using ((select public.has_permission('users', 'view')));
alter policy "add with users.create" on public.roles
  with check (((select public.has_permission('users', 'create')) AND (NOT is_super_admin)));
alter policy "change with users.edit or archive" on public.roles
  using (((select public.has_permission('users', 'edit')) OR (select public.has_permission('users', 'delete'))));
alter policy "view with users.view" on public.roles
  using ((select public.has_permission('users', 'view')));
