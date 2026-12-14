-- REC-1: unused departments and roles, and archived accounts, can be deleted.
-- Everything here is rolled back at the end.
begin;
select plan(28);

create function pg_temp.act_as(p_email text) returns void
language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', (select id from auth.users where email = p_email),
      'role', 'authenticated',
      'aal', 'aal2'
    )::text,
    true
  );
  set local role authenticated;
end;
$$;

-- Start from the seeded Admin whatever someone changed locally.
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000002', archived_at = null
  where email = 'admin-test@example.test';

-- Three accounts: archived and never used, archived but it gave someone an
-- extra permission, and active.
insert into auth.users (id, email, aud, role) values
  ('d0000000-0000-4000-a000-000000000001', 'unused@example.test', 'authenticated', 'authenticated'),
  ('d0000000-0000-4000-a000-000000000002', 'used@example.test', 'authenticated', 'authenticated'),
  ('d0000000-0000-4000-a000-000000000003', 'active@example.test', 'authenticated', 'authenticated');
insert into public.roles (id, name, archived_at) values
  ('d1000000-0000-4000-a000-000000000001', 'Unused role', now()),
  ('d1000000-0000-4000-a000-000000000002', 'Held role', now());
insert into public.role_permissions (role_id, module, action) values
  ('d1000000-0000-4000-a000-000000000001', 'payroll', 'view');
insert into public.admin_accounts (user_id, email, display_name, role_id, archived_at) values
  ('d0000000-0000-4000-a000-000000000001', 'unused@example.test', 'Unused', '00000000-0000-4000-a000-000000000002', now()),
  ('d0000000-0000-4000-a000-000000000002', 'used@example.test', 'Used', 'd1000000-0000-4000-a000-000000000002', now()),
  ('d0000000-0000-4000-a000-000000000003', 'active@example.test', 'Active', '00000000-0000-4000-a000-000000000002', null);
insert into public.permission_grants (user_id, module, action, granted_by) values
  ('d0000000-0000-4000-a000-000000000001', 'payroll', 'approve', null),
  ('d0000000-0000-4000-a000-000000000003', 'payroll', 'approve', 'd0000000-0000-4000-a000-000000000002');
insert into public.admin_preferences (user_id, theme) values ('d0000000-0000-4000-a000-000000000001', 'dark');

-- Only the Super Admin learns which archived accounts are in use.
select pg_temp.act_as('super-admin-test@example.test');
select ok(
  'd0000000-0000-4000-a000-000000000002' in (select public.archived_accounts_in_use())
    and 'd0000000-0000-4000-a000-000000000001' not in (select public.archived_accounts_in_use()),
  'an account that gave an extra permission is in use; an unused one is not');
reset role;
select pg_temp.act_as('admin-test@example.test');
select is((select count(*) from public.archived_accounts_in_use()), 0::bigint, 'an Admin gets no in-use list');

-- Roles: an Admin can't delete one; the Super Admin deletes any role nobody holds.
delete from public.roles where id = 'd1000000-0000-4000-a000-000000000001';
reset role;
select is((select count(*) from public.roles where id = 'd1000000-0000-4000-a000-000000000001'), 1::bigint, 'an Admin cannot delete a role');

select pg_temp.act_as('super-admin-test@example.test');
insert into public.roles (id, name) values ('d1000000-0000-4000-a000-000000000003', 'Active unused role');
select lives_ok($$ delete from public.roles where id = 'd1000000-0000-4000-a000-000000000003' $$, 'an unused role needs no archiving first');
select is((select count(*) from public.roles where id = 'd1000000-0000-4000-a000-000000000003'), 0::bigint, 'the unused role is gone');
select throws_ok($$ delete from public.roles where id = '00000000-0000-4000-a000-000000000002' $$, '23503', null, 'a role an account holds stays');
delete from public.roles where id = '00000000-0000-4000-a000-000000000001';
select is((select count(*) from public.roles where is_super_admin), 1::bigint, 'the Super Admin role is not deleted');
select lives_ok($$ delete from public.roles where id = 'd1000000-0000-4000-a000-000000000001' $$, 'the Super Admin deletes an archived role nobody holds');
select is((select count(*) from public.roles where id = 'd1000000-0000-4000-a000-000000000001'), 0::bigint, 'the role is gone');
select throws_ok($$ delete from public.roles where id = 'd1000000-0000-4000-a000-000000000002' $$, '23503', null, 'a role an archived account holds stays');
reset role;
select is((select count(*) from public.role_permissions where role_id = 'd1000000-0000-4000-a000-000000000001'), 0::bigint, 'its permissions went with it');

-- Accounts: Supabase Auth deletes the auth user and the rest cascades.
select set_config('request.jwt.claims', '', true);
select lives_ok($$ delete from auth.users where id = 'd0000000-0000-4000-a000-000000000001' $$, 'an unused archived account is deleted');
select is(
  (select count(*) from public.admin_accounts where user_id = 'd0000000-0000-4000-a000-000000000001')
    + (select count(*) from public.permission_grants where user_id = 'd0000000-0000-4000-a000-000000000001')
    + (select count(*) from public.admin_preferences where user_id = 'd0000000-0000-4000-a000-000000000001'),
  0::bigint, 'its account, extra permissions and theme went with it');
select throws_ok($$ delete from auth.users where id = 'd0000000-0000-4000-a000-000000000002' $$, '23503', null, 'an account that did something stays');
select throws_ok($$ delete from auth.users where id = 'd0000000-0000-4000-a000-000000000003' $$, '42501', 'Archive the account before deleting it.', 'an active account stays');

-- An account that did something is marked deleted instead.
select pg_temp.act_as('admin-test@example.test');
update public.admin_accounts set deleted_at = now(), email = 'deleted:x', role_id = null
  where user_id = 'd0000000-0000-4000-a000-000000000002';
reset role;
select is((select deleted_at from public.admin_accounts where user_id = 'd0000000-0000-4000-a000-000000000002'), null, 'an Admin cannot delete a used account');

select pg_temp.act_as('super-admin-test@example.test');
select throws_ok($$ update public.admin_accounts set deleted_at = now(), email = 'deleted:x', role_id = null
  where user_id = 'd0000000-0000-4000-a000-000000000003' $$, '42501', 'Archive the account before deleting it.', 'an active account is not marked deleted');
select lives_ok($$ update public.admin_accounts set deleted_at = now(), email = 'deleted:x', role_id = null
  where user_id = 'd0000000-0000-4000-a000-000000000002' $$, 'the Super Admin deletes a used archived account');
select throws_ok($$ update public.admin_accounts set archived_at = null
  where user_id = 'd0000000-0000-4000-a000-000000000002' $$, '42501', 'This account was deleted.', 'a deleted account cannot be restored');
select lives_ok($$ delete from public.roles where id = 'd1000000-0000-4000-a000-000000000002' $$, 'a deleted account no longer holds its role');

-- Departments: only one no employee belongs to; its job designations go too.
insert into public.departments (id, name) values ('d2000000-0000-4000-a000-000000000001', 'Unused department');
insert into public.job_designations (department_id, name) values ('d2000000-0000-4000-a000-000000000001', 'Unused job');
delete from public.role_permissions where role_id = '00000000-0000-4000-a000-000000000002' and module = 'employees' and action = 'delete';
reset role;
select pg_temp.act_as('admin-test@example.test');
delete from public.departments where id = 'd2000000-0000-4000-a000-000000000001';
reset role;
select pg_temp.act_as('super-admin-test@example.test');
select is((select count(*) from public.departments where id = 'd2000000-0000-4000-a000-000000000001'), 1::bigint, 'an Admin without employees delete keeps it');
delete from public.departments where id = 'd2000000-0000-4000-a000-000000000001';
select is((select count(*) from public.departments where id = 'd2000000-0000-4000-a000-000000000001')
  + (select count(*) from public.job_designations where department_id = 'd2000000-0000-4000-a000-000000000001'),
  0::bigint, 'an unused department goes with its job designations');
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.departments (id, name) values ('d2000000-0000-4000-a000-000000000002', 'Used department');
insert into public.job_designations (id, department_id, name) values ('d3000000-0000-4000-a000-000000000001', 'd2000000-0000-4000-a000-000000000002', 'Used job');
insert into public.employees (id, first_name, last_name, employment_type, archived_at, department_id, job_designation_id)
  values ('d4000000-0000-4000-a000-000000000001', 'Gone', 'Person', 'regular', now(), 'd2000000-0000-4000-a000-000000000002', 'd3000000-0000-4000-a000-000000000001');
select pg_temp.act_as('super-admin-test@example.test');
select throws_ok($$ delete from public.departments where id = 'd2000000-0000-4000-a000-000000000002' $$, '23503', null, 'a department an archived employee belongs to stays');

-- Employees: only an archived one never used; their rates and details go too.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.employees (id, first_name, last_name, employment_type, department_id, job_designation_id, hire_date)
  values ('d4000000-0000-4000-a000-000000000002', 'Active', 'Person', 'regular', 'd2000000-0000-4000-a000-000000000002', 'd3000000-0000-4000-a000-000000000001', '2026-01-05'),
         ('d4000000-0000-4000-a000-000000000003', 'Used', 'Person', 'regular', 'd2000000-0000-4000-a000-000000000002', 'd3000000-0000-4000-a000-000000000001', '2026-01-05');
update public.employees set archived_at = now() where id = 'd4000000-0000-4000-a000-000000000003';
insert into public.employee_rates (employee_id, daily_rate, effective_date) values ('d4000000-0000-4000-a000-000000000001', 700, '2026-01-01');
insert into public.employee_personal_details (employee_id, sex) values ('d4000000-0000-4000-a000-000000000001', 'female');
insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month) values ('d4000000-0000-4000-a000-000000000003', 'sss_salary', 500, '2026-01-01', '2026-12-01');
select pg_temp.act_as('admin-test@example.test');
select throws_ok($$ select public.delete_employee('d4000000-0000-4000-a000-000000000001') $$, '42501', null, 'an Admin without employees delete cannot delete an employee');
reset role;
select pg_temp.act_as('super-admin-test@example.test');
select throws_ok($$ select public.delete_employee('d4000000-0000-4000-a000-000000000002') $$, '42501', 'Archive the employee before deleting them.', 'an active employee stays');
select throws_ok($$ select public.delete_employee('d4000000-0000-4000-a000-000000000003') $$, '23503', null, 'a used archived employee stays');
select lives_ok($$ select public.delete_employee('d4000000-0000-4000-a000-000000000001') $$, 'an unused archived employee is deleted');
reset role;
select is((select count(*) from public.employees where id = 'd4000000-0000-4000-a000-000000000001')
  + (select count(*) from public.employee_rates where employee_id = 'd4000000-0000-4000-a000-000000000001')
  + (select count(*) from public.employee_personal_details where employee_id = 'd4000000-0000-4000-a000-000000000001'),
  0::bigint, 'their rates and personal details go too');

select * from finish();
rollback;
