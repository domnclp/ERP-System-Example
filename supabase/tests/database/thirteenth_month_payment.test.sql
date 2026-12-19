-- The 13th-month payment (PAY-8): access, never changed, one per employee and
-- year, and only after December's first cutoff is approved.
begin;
select plan(14);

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

-- A role with Payroll View and Approve.
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000098', 'Payer (test)');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-000000000098', 'payroll', 'view'),
  ('00000000-0000-4000-a000-000000000098', 'payroll', 'approve');
update public.admin_accounts set archived_at = null, role_id = '00000000-0000-4000-a000-000000000098'
where email = 'admin-test@example.test';
insert into public.employees (id, first_name, last_name, hire_date, employment_type, department_id, job_designation_id)
  values ('00000000-0000-4000-d000-000000000601', 'Ana', 'Reyes', '2044-01-03', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000013');
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000601', '2044-12-01', '2044-12-15', '2044-12-15');

-- Only the server pays (security week ticket 09): it calls pay_thirteenth_month
-- with the secret key, naming the admin.
create temp table pay as select (select id from auth.users where email = 'admin-test@example.test') as admin, $$
  select public.pay_thirteenth_month(2044,
    '[{"employee_id":"00000000-0000-4000-d000-000000000601","basic_pay":120000,"estimated_days":11,"daily_rate":645,"amount":10591.25}]',
    (select admin from pay)) $$ as sql;
grant select on pay to authenticated, service_role;

set local role anon;
select throws_ok($$ select count(*) from public.thirteenth_month_payments $$, '42501', null, 'signed-out visitors cannot read 13th-month payments');
reset role;

select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ insert into public.thirteenth_month_payments (year, employee_id, basic_pay, estimated_days, daily_rate, amount)
     values (2044, '00000000-0000-4000-d000-000000000601', 120000, 11, 645, 99999) $$,
  '42501', null, 'a Payroll Approve holder can''t save a payment directly');
reset role;
set local role service_role;
select throws_ok((select sql from pay), '23514',
  'Approve December''s first cutoff of 2044 before paying the 13th month.',
  'the payment waits for December''s first cutoff to be approved');
reset role;
select set_config('request.jwt.claims', '', true);
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000601';
insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  values ('00000000-0000-4000-f000-000000000601', '00000000-0000-4000-d000-000000000601', '{"v":1}', 8540, 7686);
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000601';

set local role service_role;
select lives_ok((select sql from pay), 'Payroll Approve saves the payment once December''s first cutoff is approved');
select is(
  (select (paid_on, saved_by) from public.thirteenth_month_payments where year = 2044),
  ((now() at time zone 'Asia/Manila')::date, (select admin from pay)),
  'it records the paid date and who saved it');
select throws_ok((select sql from pay), '23505', null, 'one payment per employee and year');
reset role;
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok($$ update public.thirteenth_month_payments set amount = 1 where year = 2044 $$, '42501', null, 'a saved payment never changes');
select throws_ok($$ delete from public.thirteenth_month_payments where year = 2044 $$, '42501', null, 'a saved payment is never deleted');
reset role;
select set_config('request.jwt.claims', '', true);

-- The Admin test account with Payroll View only.
update public.roles set archived_at = now() where lower(name) = 'payroll viewer';
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000097', 'Payroll Viewer');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000097', 'payroll', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000097' where email = 'admin-test@example.test';
delete from public.thirteenth_month_payments where year = 2044;

set local role service_role;
select throws_ok((select sql from pay), '42501', 'Paying the 13th month needs Payroll Approve.', 'Payroll View cannot save the payment');
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.thirteenth_month_payments (year, employee_id, basic_pay, estimated_days, daily_rate, amount, saved_by)
  values (2044, '00000000-0000-4000-d000-000000000601', 120000, 11, 645, 10591.25, (select admin from pay));
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*)::int from public.thirteenth_month_payments where year = 2044), 1, 'Payroll View reads the payment');
reset role;
select set_config('request.jwt.claims', '', true);

-- What the payment and the January shortfall counted stays fixed.
select throws_ok(
  $$ update public.cutoffs set status = 'in_review', status_note = 'Fix a rate' where id = '00000000-0000-4000-f000-000000000601' $$,
  '23514', 'The 13th month for 2044 is paid from this cutoff''s payslips, so it can''t go back. Correct it with an adjustment on a later cutoff.',
  'December''s first cutoff cannot go back once the 13th month is paid');
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000604', '2044-11-16', '2044-11-30', '2044-11-30');
select throws_ok(
  $$ insert into public.thirteenth_month_payments (year, employee_id, basic_pay, estimated_days, daily_rate, amount, saved_by)
     values (2044, '00000000-0000-4000-d000-000000000008', 1200, 0, null, 100, (select admin from pay)) $$,
  '23514', 'Approve the cutoff ending Nov 30, 2044 first: the 13th month counts its basic pay.',
  'the 13th month waits for every earlier cutoff of the year to be approved');
delete from public.cutoffs where id = '00000000-0000-4000-f000-000000000604';
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000602', '2044-12-16', '2044-12-31', '2044-12-31'),
  ('00000000-0000-4000-f000-000000000603', '2045-01-01', '2045-01-15', '2045-01-16');
update public.cutoffs set status = 'in_review' where id in ('00000000-0000-4000-f000-000000000602', '00000000-0000-4000-f000-000000000603');
insert into public.payslips (cutoff_id, employee_id, lines, gross, net) values
  ('00000000-0000-4000-f000-000000000602', '00000000-0000-4000-d000-000000000601', '{"v":1}', 8540, 7686),
  ('00000000-0000-4000-f000-000000000603', '00000000-0000-4000-d000-000000000601', '{"v":1}', 8540, 7686);
update public.cutoffs set status = 'approved' where id in ('00000000-0000-4000-f000-000000000602', '00000000-0000-4000-f000-000000000603');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review', status_note = 'Fix a rate' where id = '00000000-0000-4000-f000-000000000602' $$,
  '23514', 'January''s first cutoff of 2045 paid the 13th-month shortfall from this cutoff''s payslips, so it can''t go back. Correct it with an adjustment on a later cutoff.',
  'December''s second cutoff cannot go back once January''s first cutoff paid the shortfall');
select throws_ok(
  $$ insert into public.thirteenth_month_payments (year, employee_id, basic_pay, estimated_days, daily_rate, amount, saved_by)
     values (2044, '00000000-0000-4000-d000-000000000008', 1200, 0, null, 100, (select admin from pay)) $$,
  '23514', 'January''s first cutoff of 2045 is approved, so it can''t pay a 13th-month shortfall. Send it back before paying the 2044 13th month.',
  'the 13th month cannot be paid once next January''s first cutoff is approved');

select * from finish();
rollback;
