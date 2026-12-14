-- Row Level Security and append-only checks for daily rates (payroll phase 1).
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(15);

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

-- Start from the seeded state whatever someone did locally. Rolled back at the end.
update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';

-- Every rate is the employee's own (contribution-split ticket 01).
select hasnt_table('public', 'department_rates', 'department rates are gone');
select throws_ok(
  $$ insert into public.employees (first_name, last_name, status) values ('No', 'Type', 'active') $$,
  '23502', null, 'an employee needs an employment type');

-- Visitors who aren't signed in get nothing.
set local role anon;
select throws_ok($$ select count(*) from public.employee_rates $$, '42501', null, 'signed-out visitors cannot read rates');
reset role;

-- Before the authenticator code, no pay data.
select pg_temp.act_as('admin-test@example.test', 'aal1');
select is((select count(*) from public.employee_rates), 0::bigint, 'no rates before the authenticator code');
reset role;

-- The Admin role has Payroll View and Edit.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select ok((select count(*) from public.employee_rates) > 0, 'Admin sees rates');
select lives_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date)
     values ('00000000-0000-4000-d000-000000000008', 650, '2030-01-01') $$,
  'Admin can add an individual rate');
select throws_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date)
     values ('00000000-0000-4000-d000-000000000008', 660, '2030-01-01') $$,
  '23505', null, 'only one active rate per employee per date');
select throws_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date, created_by)
     values ('00000000-0000-4000-d000-000000000008', 650, '2030-02-01', (select id from auth.users where email = 'super-admin-test@example.test')) $$,
  '42501', null, 'a rate cannot claim someone else made it');
select throws_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date)
     values ('00000000-0000-4000-d000-000000000008', 0, '2030-03-01') $$,
  '23514', null, 'a rate must be more than zero');
select throws_ok(
  $$ update public.employee_rates set daily_rate = 999 where effective_date = '2030-01-01' $$,
  '42501', null, 'a saved rate cannot be changed');
select lives_ok(
  $$ update public.employee_rates set archived_at = now() where effective_date = '2030-01-01' $$,
  'Admin can archive a mistaken rate');
select throws_ok(
  $$ update public.employee_rates set archived_at = null where effective_date = '2030-01-01' $$,
  '42501', null, 'an archived rate stays archived');
select throws_ok(
  $$ delete from public.employee_rates $$,
  '42501', null, 'nobody can hard-delete a rate');
reset role;

-- A role without Payroll View sees no rates and cannot add one. Set up as the
-- database owner, so clear the signed-in claims first.
select set_config('request.jwt.claims', '', true);
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000ff', 'Records Clerk (test)');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-0000000000ff', 'employees', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000ff'
  where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.employee_rates), 0::bigint, 'no Payroll View, no rates');
select throws_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date)
     values ('00000000-0000-4000-d000-000000000008', 700, '2030-04-01') $$,
  '42501', null, 'no Payroll Edit, cannot add a rate');
reset role;

select * from finish();
rollback;
