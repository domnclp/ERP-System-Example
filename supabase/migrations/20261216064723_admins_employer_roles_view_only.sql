-- Admins, Employer and Roles (the users module) offers View only (ACC-5).
-- Only the Super Admin changes accounts, roles, role permissions and extra permissions.
-- The app already allowed only them; before this, Users Create, Edit or Archive let
-- someone do it through the Data API, including making themselves Super Admin.

-- No role or admin may hold a users permission other than View.
delete from public.role_permissions where module = 'users' and action <> 'view';
delete from public.permission_grants where module = 'users' and action <> 'view';
alter table public.role_permissions add constraint role_permissions_users_view_only
  check (module <> 'users' or action = 'view');
alter table public.permission_grants add constraint permission_grants_users_view_only
  check (module <> 'users' or action = 'view');

-- Roles: the Super Admin adds and changes them.
drop policy "add with users.create" on public.roles;
drop policy "change with users.edit or archive" on public.roles;
create policy "add as super admin" on public.roles for insert to authenticated
  with check ((select public.is_super_admin()) and not is_super_admin);
create policy "change as super admin" on public.roles for update to authenticated
  using ((select public.is_super_admin()));

-- Role permissions: the Super Admin ticks them.
drop policy "add with users.edit" on public.role_permissions;
drop policy "remove with users.edit" on public.role_permissions;
create policy "add as super admin" on public.role_permissions for insert to authenticated
  with check ((select public.is_super_admin()));
create policy "remove as super admin" on public.role_permissions for delete to authenticated
  using ((select public.is_super_admin()));

-- Accounts: the Super Admin adds and changes them.
drop policy "add with users.create" on public.admin_accounts;
drop policy "change with users.edit or archive" on public.admin_accounts;
create policy "add as super admin" on public.admin_accounts for insert to authenticated
  with check ((select public.is_super_admin()));
create policy "change as super admin" on public.admin_accounts for update to authenticated
  using ((select public.is_super_admin()));

-- Extra permissions: the Super Admin gives and archives them.
drop policy "add with users.edit" on public.permission_grants;
drop policy "change with users.edit or archive" on public.permission_grants;
create policy "add as super admin" on public.permission_grants for insert to authenticated
  with check ((select public.is_super_admin()));
create policy "change as super admin" on public.permission_grants for update to authenticated
  using ((select public.is_super_admin()));

-- The Employer page opens with Payroll View or Users View. Only the Super Admin changes it.
drop policy "view with payroll.view" on public.employer;
create policy "view with payroll.view or users.view" on public.employer for select to authenticated
  using ((select public.has_permission('payroll', 'view')) or (select public.has_permission('users', 'view')));
