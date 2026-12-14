-- Row Level Security checks for accounts, roles and employees.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(23);

create function pg_temp.act_as(p_email text, p_aal text) returns void
language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', (select id from auth.users where email = p_email),
      'role', 'authenticated',
      'aal', p_aal
    )::text,
    true
  );
  set local role authenticated;
end;
$$;

-- Start from the seeded state whatever someone did locally (for example,
-- archived the Admin test account). Everything here is rolled back at the end.
update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
update public.employees set archived_at = null;
-- However many employees the local data has (the seed, db:scale or db:year).
create temp table t_employees as select count(*) as n from public.employees;
grant select on t_employees to authenticated;

-- Visitors who aren't signed in get nothing.
set local role anon;
select throws_ok($$ select count(*) from public.employees $$, '42501', null, 'signed-out visitors cannot read employees');
reset role;

-- An Admin who has signed in with Google but not entered the code yet.
select pg_temp.act_as('admin-test@example.test', 'aal1');
select is((select count(*) from public.employees), 0::bigint, 'no employee data before the authenticator code');
select is((select count(*) from public.my_account()), 1::bigint, 'own account readable before the code');
reset role;

-- The Admin after the authenticator code.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.employees), (select n from t_employees), 'Admin sees every employee');
select lives_ok($$ update public.employees set job_designation_id = '00000000-0000-4000-b100-000000000022' where employee_no = 'AEP-2020-002' $$, 'Admin can edit an employee');
select lives_ok($$ update public.employees set archived_at = now() where employee_no = 'AEP-2020-001' $$, 'Admin can archive an employee');
select throws_ok($$ delete from public.employees where employee_no = 'AEP-2022-001' $$, '42501', null, 'nobody can hard-delete an employee');
select is((select count(*) from public.roles), 0::bigint, 'Admin cannot see roles');
select is((select count(*) from public.admin_accounts), 1::bigint, 'Admin sees only their own account');
select throws_ok(
  $$ insert into public.admin_accounts (user_id, email, display_name, role_id)
     values (gen_random_uuid(), 'x@example.test', 'X', '00000000-0000-4000-a000-000000000002') $$,
  '42501', null, 'Admin cannot create accounts');
select ok(not public.has_permission('payroll', 'approve'), 'Admin cannot approve payroll');
select ok(not public.has_permission('payroll', 'export'), 'Admin cannot export payroll');
select ok(public.has_permission('payroll', 'edit'), 'Admin can edit payroll');
reset role;

-- The Super Admin after the authenticator code.
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select is((select count(*) from public.roles), 17::bigint, 'Super Admin sees the 2 starter roles and the 15 for heads and office staff');
select is(
  (select count(*) from public.role_permissions where role_id between '00000000-0000-4000-a000-000000000005' and '00000000-0000-4000-a000-000000000017'
    and not (role_id = '00000000-0000-4000-a000-000000000016' and module = 'inventory' and action = 'delete')),
  0::bigint, 'the starter roles for heads and office staff have no permissions, except the Logistics roles'' Attendance and the Procurement Head''s Inventory Archive (INV-16)');
select lives_ok($$ insert into public.roles (name) values ('Payroll Clerk') $$, 'Super Admin can create a role');
select throws_ok(
  $$ update public.roles set archived_at = now() where is_super_admin $$,
  '42501', null, 'the Super Admin role cannot be archived');
select lives_ok($$ update public.roles set archived_at = now() where name = 'Payroll Clerk' $$, 'Super Admin can archive a role');
select lives_ok($$ update public.roles set archived_at = now() where name = 'Admin' $$, 'Super Admin can archive a role an admin holds');
select throws_ok(
  $$ update public.admin_accounts set archived_at = now() where email = 'super-admin-test@example.test';
     set constraints all immediate $$,
  '42501', null, 'the last Super Admin cannot be archived');
reset role;

-- An admin whose role is archived keeps the account but no permissions.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select ok(not public.has_permission('employees', 'view'), 'an archived role gives no permissions');
reset role;
select set_config('request.jwt.claims', '', true);

-- An archived account loses everything, even with a valid session.
update public.admin_accounts set archived_at = now() where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.employees), 0::bigint, 'archived account sees no employees');
select ok(not public.has_permission('employees', 'view'), 'archived account has no permissions');
reset role;

select * from finish();
rollback;
