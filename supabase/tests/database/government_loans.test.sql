-- Government loans (PAY-4): Payroll View reads, Payroll Edit writes, never deleted,
-- and the guard's rules.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(16);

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

update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
-- An employee with no loans yet, so loans entered by hand locally don't get in the way.
create temp table t as select (
  select id from public.employees e where not exists (select 1 from public.government_loans l where l.employee_id = e.id) order by employee_no limit 1
) as e;
grant select on t to authenticated;

set local role anon;
select throws_ok($$ select count(*) from public.government_loans $$, '42501', null, 'signed-out visitors cannot read government loans');
reset role;

-- Payroll View and Edit.
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000fa', 'Payroll Clerk (test)');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-0000000000fa', 'payroll', 'view'),
  ('00000000-0000-4000-a000-0000000000fa', 'payroll', 'edit');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000fa' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month)
     values ((select e from t), 'sss_salary', 1200, '2026-12-01', '2028-11-01') $$,
  'Payroll Edit can add a government loan');
select throws_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month)
     values ((select e from t), 'pagibig_calamity', 500, '2027-03-01', '2027-02-01') $$,
  '23514', 'The last month can''t be before the first month. Change one of them.', 'the last month is never before the first');
select throws_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month)
     values ((select e from t), 'pagibig_calamity', 0, '2027-03-01', '2027-03-01') $$,
  '23514', 'The monthly amount must be more than ₱0.', 'the amount is more than ₱0');
select throws_ok(
  $$ update public.government_loans set monthly_amount = 1300 where employee_id = (select e from t) $$,
  '23514', null, 'a loan''s amount never changes in place');
select lives_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month)
     values ((select e from t), 'sss_salary', 900, '2028-11-01', '2029-10-01') $$,
  'two active loans of one kind can share months');
select lives_ok(
  $$ update public.government_loans set archived_at = now() where employee_id = (select e from t) $$,
  'Payroll Edit can archive a government loan');
select lives_ok(
  $$ update public.government_loans set archived_at = null where employee_id = (select e from t) $$,
  'Payroll Edit can restore a government loan');
select throws_ok($$ delete from public.government_loans $$, '42501', null, 'nobody can hard-delete a government loan');
-- The application number (PAY-4): Pag-IBIG loans only, at most 20 characters.
select lives_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month, application_no)
     values ((select e from t), 'pagibig_multi_purpose', 700, '2026-12-01', '2028-11-01', '12345678901234567890') $$,
  'a Pag-IBIG loan takes an application number of 20 characters');
select throws_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month, application_no)
     values ((select e from t), 'pagibig_calamity', 700, '2026-12-01', '2028-11-01', '123456789012345678901') $$,
  '23514', null, 'an application number is at most 20 characters');
select throws_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month, application_no)
     values ((select e from t), 'pagibig_calamity', 700, '2026-12-01', '2028-11-01', ' 1234 ') $$,
  '23514', null, 'an application number is trimmed');
select throws_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month, application_no)
     values ((select e from t), 'sss_salary', 700, '2026-12-01', '2028-11-01', '1234') $$,
  '23514', null, 'an SSS loan has no application number');
reset role;

-- Payroll View only.
select set_config('request.jwt.claims', '', true);
delete from public.role_permissions where role_id = '00000000-0000-4000-a000-0000000000fa' and action = 'edit';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.government_loans where employee_id = (select e from t)), 3::bigint, 'Payroll View reads government loans');
select throws_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month)
     values ((select e from t), 'sss_calamity', 800, '2026-12-01', '2027-11-01') $$,
  '42501', null, 'Payroll View cannot add a government loan');
reset role;

-- No Payroll access.
select set_config('request.jwt.claims', '', true);
delete from public.role_permissions where role_id = '00000000-0000-4000-a000-0000000000fa';
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-0000000000fa', 'employees', 'view');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.government_loans), 0::bigint, 'without Payroll View, no government loans');
reset role;

select * from finish();
rollback;
