-- First and second cutoff marks, the minimum wage, rate rules and the Holiday
-- attendance status (contribution-split tickets 02, 04 and 05).
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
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

update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
-- March 2041: a first cutoff and a second cutoff, both open.
insert into public.cutoffs (id, period_start, period_end, pay_day, pay_month, half) values
  ('00000000-0000-4000-f000-000000000501', '2041-03-01', '2041-03-15', '2041-03-16', '2041-03-01', 'first'),
  ('00000000-0000-4000-f000-000000000502', '2041-03-16', '2041-03-31', '2041-04-01', '2041-03-01', 'month_end');

-- A new hire with no rate yet (PAY-2: their first rate may start mid-cutoff).
insert into public.employees (id, first_name, last_name, employment_type, department_id, job_designation_id)
  values ('00000000-0000-4000-d000-0000000005f1', 'New', 'Hire', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000013');

insert into public.holidays (holiday_date, name, kind) values ('2041-03-11', 'Test Holiday', 'regular'), ('2041-03-13', 'Test Special Day', 'special_non_working');

select pg_temp.act_as('admin-test@example.test', 'aal2');

-- Holiday attendance
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000009', '2041-03-11', 'holiday') $$,
  'a regular holiday can be marked Holiday');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000009', '2041-03-12', 'holiday') $$,
  '23514', null, 'a day that isn''t a holiday can''t be marked Holiday');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000009', '2041-03-13', 'holiday') $$,
  '23514', null, 'a special non-working day can''t be marked Holiday: no work, no pay');
select throws_ok(
  $$ update public.attendance_days set status = 'absent' where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2041-03-11' $$,
  '23514', null, 'a regular holiday can''t be marked Absent');

-- Marks
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day, pay_month, half) values ('2041-02-20', '2041-02-28', '2041-02-28', '2041-03-01', 'first') $$,
  '23505', null, 'a month has one first cutoff');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day, pay_month, half) values ('2041-05-20', '2041-05-31', '2041-06-01', '2041-05-01', 'month_end'),
                                                                                  ('2041-06-01', '2041-06-10', '2041-06-11', '2041-05-01', 'first') $$,
  '23514', 'A month''s first cutoff has to end before its second cutoff starts.', 'a first cutoff can''t come after its month end');
select lives_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2041-04-01', '2041-04-15', '2041-04-15') $$,
  'a cutoff with only dates gets the mark the form would fill in');
select is(
  (select half::text || ' ' || pay_month::text from public.cutoffs where period_start = '2041-04-01'),
  'first 2041-04-01', 'the period end''s month, and first by the 15th');

-- Minimum wage
select lives_ok(
  $$ insert into public.minimum_wages (daily_rate, effective_date) values (700, '2041-03-16') $$,
  'Payroll Edit adds a minimum wage');
select throws_ok($$ delete from public.minimum_wages $$, '42501', null, 'nobody can hard-delete a minimum wage');

-- Rates
select throws_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date) values ('00000000-0000-4000-d000-000000000009', 800, '2041-03-20') $$,
  '23514', 'A new rate starts on the first day of an open cutoff, or after the last cutoff ends.', 'a rate can''t start in the middle of a cutoff');
select lives_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date) values ('00000000-0000-4000-d000-0000000005f1', 800, '2041-03-20') $$,
  'a new hire''s first rate can start in the middle of an open cutoff');
select throws_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date) values ('00000000-0000-4000-d000-0000000005f1', 820, '2041-03-25') $$,
  '23514', 'A new rate starts on the first day of an open cutoff, or after the last cutoff ends.', 'their second rate can''t');
select throws_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date) values ('00000000-0000-4000-d000-000000000009', 690, '2041-03-16') $$,
  '23514', 'A regular''s daily rate can''t be below the ₱700.00 minimum wage.', 'a regular can''t be below the minimum');
select lives_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date) values ('00000000-0000-4000-d000-000000000008', 610, '2041-03-16') $$,
  'a project-based employee can be below the minimum (PAY-24, owner 2026-12-16)');
select throws_ok(
  $$ update public.employees set employment_type = 'regular' where id = '00000000-0000-4000-d000-000000000008' $$,
  '23514', 'Their daily rate is below the minimum wage. Raise it before making them regular.', 'nobody becomes regular below the minimum');
select lives_ok(
  $$ update public.employees set employment_type = 'contractual' where id = '00000000-0000-4000-d000-000000000008' $$,
  'a non-regular can change to another non-regular type');

-- Review
select lives_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000501' $$,
  'the first cutoff goes for review: the old minimum is met');
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  values ('00000000-0000-4000-f000-000000000501', '00000000-0000-4000-d000-000000000009', '{"v":6,"sss":"100.00","pagibig":"0.00"}', 100, 90);
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000501';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000502' $$,
  '23514', null, 'the month end can''t go for review with a regular below the new minimum');
select throws_matching(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000502' $$,
  '^Raise these regulars to(?!.*Paolo)', 'it names regulars only, not the contractual employee below it');
select throws_ok(
  $$ update public.employees set employment_type = 'contractual' where id = '00000000-0000-4000-d000-000000000009' $$,
  '23514', 'Approve this month''s second cutoff first: the first cutoff took their contributions as a regular.',
  'a regular whose first cutoff took contributions stays regular until the month end is approved');
reset role;

select * from finish();
rollback;
