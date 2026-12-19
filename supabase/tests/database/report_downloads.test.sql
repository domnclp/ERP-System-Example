-- Download log (PAY-10): Payroll Export adds a row, who and when come from the
-- defaults, Payroll View reads, and nobody changes or deletes a row.
-- Run with:  npx supabase test db
begin;
select plan(21);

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

update public.admin_accounts set archived_at = null where email in ('admin-test@example.test', 'super-admin-test@example.test');

-- The Admin test account as a clerk with Payroll View and Export.
update public.roles set archived_at = now() where lower(name) = 'payroll clerk';
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000094', 'Payroll Clerk');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-000000000094', 'payroll', 'view'), ('00000000-0000-4000-a000-000000000094', 'payroll', 'export');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000094' where email = 'admin-test@example.test';

set local role anon;
select throws_ok($$ select * from public.report_downloads $$, '42501', null, 'signed-out visitors cannot read the log');
reset role;

select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.report_downloads (report, period) values ('sss', '2027-01-01'), ('bir_2316', '2026-01-01') $$,
  'Payroll Export logs a download');
select is(
  (select count(*)::int from public.report_downloads where downloaded_by = auth.uid() and downloaded_at = now()),
  2, 'who and when come from the sign-in and the clock');
select throws_ok(
  $$ insert into public.report_downloads (report, period, downloaded_by) values ('sss', '2027-01-01', gen_random_uuid()) $$,
  '42501', null, 'nobody logs a download for someone else');
select throws_ok(
  $$ insert into public.report_downloads (report, period, downloaded_at) values ('sss', '2027-01-01', now() - interval '1 day') $$,
  '42501', null, 'nobody backdates a download');
select throws_ok(
  $$ insert into public.report_downloads (report, period) values ('sss', '2027-01-15') $$,
  '23514', null, 'a period is a month');
select throws_ok(
  $$ insert into public.report_downloads (report, period) values ('bir_2316', '2026-12-01') $$,
  '23514', null, 'a year-end report''s period is January 1 of its year');
-- REC-3: cutoff exports and payslip PDFs carry their cutoff, and its first day as the period.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000094', '2045-01-01', '2045-01-15', '2045-01-16');
create temp table c as select id, period_start from public.cutoffs where id = '00000000-0000-4000-f000-000000000094';
grant select on c to authenticated;
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.report_downloads (report, period, cutoff_id) select 'register_csv', period_start, id from c $$,
  'Payroll Export logs a cutoff export');
select lives_ok(
  $$ insert into public.report_downloads (report, period, cutoff_id, employee_id) select 'payslip', period_start, id, gen_random_uuid() from c $$,
  'and a payslip PDF, with whose it was');
select throws_ok(
  $$ insert into public.report_downloads (report, period) values ('payout', '2027-01-01') $$,
  '23514', null, 'a cutoff export needs its cutoff');
select throws_ok(
  $$ insert into public.report_downloads (report, period, cutoff_id) select 'sss', date '2027-01-01', id from c $$,
  '23514', null, 'a report has none');
select throws_ok($$ update public.report_downloads set period = '2027-02-01' $$, '42501', null, 'nobody changes a download');
select throws_ok($$ delete from public.report_downloads $$, '42501', null, 'nobody deletes a download');
reset role;
select set_config('request.jwt.claims', '', true);

-- Payroll View only.
delete from public.role_permissions where role_id = '00000000-0000-4000-a000-000000000094' and action = 'export';
select pg_temp.act_as('admin-test@example.test', 'aal2');
-- Only this test's rows: real downloads sit in the shared log too.
select is((select count(*)::int from public.report_downloads where downloaded_at = now()), 4, 'Payroll View reads the log');
select throws_ok(
  $$ insert into public.report_downloads (report, period) values ('sss', '2027-01-01') $$,
  '42501', null, 'Payroll View alone cannot log a download');
select throws_ok(
  $$ insert into public.report_downloads (report, period, employee_id) values ('employee_record', '2027-01-01', gen_random_uuid()) $$,
  '42501', null, 'nor a copy of an employee''s record without Employees View');
reset role;
select set_config('request.jwt.claims', '', true);

-- REC-9: Employees View and Payroll View log a copy of an employee's record, with whose it was.
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000094', 'employees', 'view');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.report_downloads (report, period, employee_id) values ('employee_record', '2027-01-01', gen_random_uuid()) $$,
  'Employees View and Payroll View log a copy of an employee''s record');
select throws_ok(
  $$ insert into public.report_downloads (report, period) values ('employee_record', '2027-01-01') $$,
  '23514', null, 'a copy of a record needs its employee');
select throws_ok(
  $$ insert into public.report_downloads (report, period, employee_id) values ('sss', '2027-01-01', gen_random_uuid()) $$,
  '42501', null, 'and those permissions log nothing else');
reset role;
select set_config('request.jwt.claims', '', true);

-- No payroll access.
delete from public.role_permissions where role_id = '00000000-0000-4000-a000-000000000094';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*)::int from public.report_downloads), 0, 'without Payroll View the log reads as empty');
reset role;

-- The Super Admin logs a download too.
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok($$ insert into public.report_downloads (report, period) values ('thirteenth_month', '2026-01-01') $$, 'the Super Admin logs a download');
reset role;

select * from finish();
rollback;
