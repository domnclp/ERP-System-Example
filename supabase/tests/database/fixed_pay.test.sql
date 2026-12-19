-- Fixed pay (PAY-28, fixed-pay ticket 01): pay basis switches are dated rows,
-- read with Payroll View, added and removed with Payroll Edit, never deleted.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(22);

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
-- Juan and Ana are regular, Rosa is contractual. March 2045 has two open cutoffs.
insert into public.employees (id, first_name, last_name, hire_date, employment_type, department_id, job_designation_id) values
  ('00000000-0000-4000-d000-000000000601', 'Juan', 'Dela Cruz', '2045-01-02', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012'),
  ('00000000-0000-4000-d000-000000000602', 'Ana', 'Lopez', '2045-01-02', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012'),
  ('00000000-0000-4000-d000-000000000603', 'Rosa', 'Reyes', '2045-01-02', 'contractual', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012');
insert into public.cutoffs (id, period_start, period_end, pay_day, pay_month, half) values
  ('00000000-0000-4000-f000-000000000601', '2045-03-01', '2045-03-15', '2045-03-15', '2045-03-01', 'first'),
  ('00000000-0000-4000-f000-000000000602', '2045-03-16', '2045-03-31', '2045-03-31', '2045-03-01', 'month_end');

-- Signed out, or before the authenticator code: nothing.
set local role anon;
select throws_ok($$ select count(*) from public.employee_pay_basis $$, '42501', null, 'signed-out visitors cannot read pay basis');
reset role;
select pg_temp.act_as('admin-test@example.test', 'aal1');
select throws_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date) values ('00000000-0000-4000-d000-000000000601', 'fixed', '2045-03-01') $$,
  '42501', null, 'no switch before the authenticator code');
reset role;

-- The Admin role has Payroll View and Edit.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date) values ('00000000-0000-4000-d000-000000000601', 'fixed', '2045-03-01') $$,
  'Payroll Edit puts a regular on fixed pay from an open cutoff''s first day');
select is((select count(*)::int from public.employee_pay_basis where employee_id = '00000000-0000-4000-d000-000000000601'), 1,
  'Payroll View reads it');
select throws_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date) values ('00000000-0000-4000-d000-000000000601', 'daily', '2045-03-20') $$,
  '23514', 'A switch starts on the first day of an open cutoff, or after the last cutoff ends.', 'a switch can''t start in the middle of a cutoff');
select lives_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date) values ('00000000-0000-4000-d000-000000000601', 'daily', '2045-03-16') $$,
  'a switch back to daily pay starts on a later open cutoff');
select lives_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date) values ('00000000-0000-4000-d000-000000000602', 'fixed', '2045-04-01') $$,
  'a switch can start after the last cutoff ends');
select throws_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date) values ('00000000-0000-4000-d000-000000000602', 'daily', '2045-04-01') $$,
  '23505', null, 'one switch per employee per date');
select throws_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date) values ('00000000-0000-4000-d000-000000000603', 'fixed', '2045-03-01') $$,
  '23514', 'Only a regular employee can be on fixed pay.', 'a contractual employee can''t be on fixed pay');
select throws_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date, created_by)
     values ('00000000-0000-4000-d000-000000000602', 'daily', '2045-03-16', (select id from auth.users where email = 'super-admin-test@example.test')) $$,
  '42501', null, 'a switch cannot claim someone else made it');
select throws_ok(
  $$ update public.employee_pay_basis set start_date = '2045-03-16' where employee_id = '00000000-0000-4000-d000-000000000602' $$,
  '42501', 'A saved switch can''t be changed. Remove it and add a new one.', 'a saved switch cannot be changed');
select throws_ok($$ delete from public.employee_pay_basis $$, '42501', null, 'nobody can hard-delete a switch');
select throws_ok(
  $$ update public.employees set employment_type = 'contractual' where id = '00000000-0000-4000-d000-000000000602' $$,
  '23514', 'Switch Ana back to daily pay first.', 'a regular on fixed pay stays regular');
select lives_ok(
  $$ update public.employee_pay_basis set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000602' $$,
  'an unused switch can be removed');
select lives_ok(
  $$ update public.employees set employment_type = 'contractual' where id = '00000000-0000-4000-d000-000000000602' $$,
  'once it''s removed, the type can change');
select throws_ok(
  $$ update public.employee_pay_basis set archived_at = null where employee_id = '00000000-0000-4000-d000-000000000602' $$,
  '42501', 'A removed switch stays removed. Add a new one instead.', 'a removed switch stays removed');
reset role;

-- Every switch is in the audit log, under the employee's name.
select results_eq(
  $$ select action, subject, new ->> 'basis' from public.audit_log where table_name = 'employee_pay_basis' and record_id =
       (select id::text from public.employee_pay_basis where employee_id = '00000000-0000-4000-d000-000000000601' and basis = 'fixed') $$,
  $$ values ('insert', 'Juan Dela Cruz', 'fixed') $$,
  'adding a switch is logged');

-- Juan's March 1–15 payslip is approved on fixed pay.
select set_config('request.jwt.claims', '', true);
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000601';
insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  values ('00000000-0000-4000-f000-000000000601', '00000000-0000-4000-d000-000000000601', '{"v":20}', 100, 100);
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000601';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.employee_pay_basis set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000601' and basis = 'fixed' $$,
  '23514', 'This switch was used on an approved payslip, so it stays.', 'a used switch stays');
reset role;

-- March 16–31 goes for review, paying Juan's switch back to daily pay.
-- February 16–28 is added late and stays Open.
select set_config('request.jwt.claims', '', true);
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000602';
insert into public.cutoffs (period_start, period_end, pay_day, pay_month, half)
  values ('2045-02-16', '2045-02-28', '2045-02-28', '2045-02-01', 'month_end');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.employee_pay_basis set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000601' and basis = 'daily' $$,
  '23514', 'Send Mar 16–31 back to Open before removing this switch.', 'a switch an In review cutoff pays stays until it''s sent back');
select throws_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date) values ('00000000-0000-4000-d000-000000000601', 'fixed', '2045-02-16') $$,
  '23514', 'A switch starts on the first day of an open cutoff, or after the last cutoff ends.', 'an open cutoff before one past Open can''t start a switch');
reset role;

-- Payroll View only: reads, but can't switch.
select set_config('request.jwt.claims', '', true);
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000006ff', 'Payroll Viewer (test)');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-0000000006ff', 'payroll', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000006ff' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select ok((select count(*) from public.employee_pay_basis) > 0, 'Payroll View reads switches');
select throws_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date) values ('00000000-0000-4000-d000-000000000601', 'fixed', '2045-04-01') $$,
  '42501', null, 'Payroll View alone cannot switch');
reset role;

select * from finish();
rollback;
