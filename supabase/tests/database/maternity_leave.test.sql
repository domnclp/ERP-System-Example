-- Maternity leave periods (PAY-27, RA 11210): who may have one, the days it
-- writes, that those days can't be changed by hand while it stands, and its
-- pay, after which the period can't change.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(26);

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
-- Liza (woman), Rosa (woman, not a solo parent), Ben (man). No holidays in
-- 2031 yet, and Sundays off. Mar 1–15 is Open; Feb 16–28 is locked.
insert into public.employees (id, employee_no, first_name, last_name, department_id, job_designation_id, hire_date, status, employment_type) values
  ('00000000-0000-4000-d000-000000000921', 'EMP-9921', 'Liza', 'Ina', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular'),
  ('00000000-0000-4000-d000-000000000922', 'EMP-9922', 'Rosa', 'Dos', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular'),
  ('00000000-0000-4000-d000-000000000923', 'EMP-9923', 'Ben', 'Tres', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular');
insert into public.employee_personal_details (employee_id, sex, civil_status) values
  ('00000000-0000-4000-d000-000000000921', 'female', 'married'),
  ('00000000-0000-4000-d000-000000000922', 'female', 'married'),
  ('00000000-0000-4000-d000-000000000923', 'male', 'married');
insert into public.cutoffs (id, period_start, period_end, pay_day, pay_month, half) values
  ('00000000-0000-4000-c000-000000000921', '2031-03-01', '2031-03-15', '2031-03-15', '2031-03-01', 'first'),
  ('00000000-0000-4000-c000-000000000922', '2031-02-16', '2031-02-28', '2031-02-28', '2031-02-01', 'month_end');
update public.cutoffs set status = 'in_review', status_note = null where id = '00000000-0000-4000-c000-000000000922';
insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  values ('00000000-0000-4000-c000-000000000922', '00000000-0000-4000-d000-000000000922', '{"v":1}', 0, 0);
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-c000-000000000922';
update public.cutoffs set status = 'locked' where id = '00000000-0000-4000-c000-000000000922';
-- Liza worked Tue Mar 4 and rested on Sun Mar 9 (rest day or holiday work).
insert into public.attendance_days (employee_id, work_date, status, source, morning_in, morning_out, afternoon_in, afternoon_out) values
  ('00000000-0000-4000-d000-000000000921', '2031-03-04', 'present', 'manual', '08:00', '12:00', '13:00', '17:00'),
  ('00000000-0000-4000-d000-000000000921', '2031-03-09', 'present', 'manual', '08:00', '12:00', '13:00', '17:00');

-- Someone with Employees View and Payroll View, Create, Edit and Delete, no Payroll Approve.
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000fc', 'Timekeeper (maternity test)');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-0000000000fc', 'employees', 'view'),
  ('00000000-0000-4000-a000-0000000000fc', 'attendance', 'view'),
  ('00000000-0000-4000-a000-0000000000fc', 'attendance', 'create'),
  ('00000000-0000-4000-a000-0000000000fc', 'attendance', 'edit'),
  ('00000000-0000-4000-a000-0000000000fc', 'attendance', 'delete');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000fc' where email = 'admin-test@example.test';

-- The Super Admin, who holds Payroll Approve, records the periods.
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select throws_ok(
  $$ insert into public.maternity_leave_periods (employee_id, starts_on, days, filed_on) values ('00000000-0000-4000-d000-000000000923', '2031-03-03', 105, '2031-02-20') $$,
  '23514', 'Maternity leave is for a woman. Set the sex to Female on the employee page.', 'refused for a man');
select throws_ok(
  $$ insert into public.maternity_leave_periods (employee_id, starts_on, days, filed_on) values ('00000000-0000-4000-d000-000000000922', '2031-03-03', 120, '2031-02-20') $$,
  '23514', '120 days is for a solo parent. Mark her as a solo parent first, or choose 105 days.', '120 days refused for someone not marked a solo parent');
select throws_ok(
  $$ insert into public.maternity_leave_periods (employee_id, starts_on, days, filed_on) values ('00000000-0000-4000-d000-000000000922', '2031-02-23', 60, '2031-02-20') $$,
  '23514', 'The Feb 16–28 cutoff is past Open, so its days can''t become maternity leave. Start the period after it.', 'a period over a locked cutoff is refused');
select lives_ok(
  $$ insert into public.maternity_leave_periods (id, employee_id, starts_on, days, filed_on) values ('00000000-0000-4000-e000-000000000921', '00000000-0000-4000-d000-000000000921', '2031-03-03', 105, '2031-02-20') $$,
  'a woman''s 105-day period is recorded');
-- Mar 3 to Jun 15, 2031 is 15 weeks: 90 working days and 15 Sundays.
select is(
  (select count(*) from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000921' and archived_at is null and status = 'maternity_leave'),
  90::bigint, 'every working day in the period is a Maternity leave day, past the cutoffs that exist');
select is(
  (select status::text from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000921' and archived_at is null and work_date = '2031-03-04'),
  'maternity_leave', 'the entry on Mar 4 is replaced');
select is(
  (select status::text from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000921' and archived_at is null and work_date = '2031-03-09'),
  'present', 'the rest day stays as it was');
select throws_ok(
  $$ insert into public.maternity_leave_periods (employee_id, starts_on, days, filed_on) values ('00000000-0000-4000-d000-000000000921', '2031-06-01', 60, '2031-05-20') $$,
  '23514', 'She already has maternity leave on some of these days. Archive that period first.', 'an overlapping period is refused');
select throws_ok(
  $$ update public.maternity_leave_periods set days = 60 where id = '00000000-0000-4000-e000-000000000921' $$,
  '23514', 'A maternity leave period can''t be changed. Archive it and record it again.', 'a period can''t be changed');
reset role;

-- The timekeeper reads no periods and can't change their days.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.maternity_leave_periods), 0::bigint, 'Employees View without Payroll Approve reads no periods');
select throws_ok(
  $$ update public.attendance_days set status = 'present', morning_in = '08:00', morning_out = '12:00', afternoon_in = '13:00', afternoon_out = '17:00'
     where employee_id = '00000000-0000-4000-d000-000000000921' and work_date = '2031-03-05' and archived_at is null $$,
  '23514', 'Mar 5, 2031 is in a maternity leave period. A Payroll approver can change the period on the employee page.', 'a hand edit on a period day is refused');
select throws_ok(
  $$ update public.attendance_days set archived_at = now()
     where employee_id = '00000000-0000-4000-d000-000000000921' and work_date = '2031-03-05' and archived_at is null $$,
  '23514', 'Mar 5, 2031 is in a maternity leave period. A Payroll approver can change the period on the employee page.', 'clearing a period day by hand is refused');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000922', '2031-03-05', 'maternity_leave', 'manual') $$,
  '23514', 'Maternity leave is recorded as a period on the employee page.', 'Maternity leave can''t be picked by hand');
reset role;

select set_config('request.jwt.claims', '', true);
select ok(not public.attendance_is_day_request('maternity_leave'), 'maternity leave makes no day request');
-- Rosa's special leave for women from Mon Feb 3 runs on over a maternity day
-- on Feb 4 (written with the triggers off), so on Feb 5 its last day is still
-- Apr 2: 49 working days left.
insert into public.attendance_days (employee_id, work_date, status, source) values
  ('00000000-0000-4000-d000-000000000922', '2031-02-03', 'special_leave_women', 'manual');
set local session_replication_role = replica;
insert into public.attendance_days (employee_id, work_date, status, source) values
  ('00000000-0000-4000-d000-000000000922', '2031-02-04', 'maternity_leave', 'manual');
set local session_replication_role = origin;
select is(
  (select days_left from public.statutory_leave_check('00000000-0000-4000-d000-000000000922', '2031-02-05', 'special_leave_women', null)),
  49, 'a maternity day doesn''t break a run of special leave for women');

-- Archiving the period archives its days.
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
update public.maternity_leave_periods set archived_at = now() where id = '00000000-0000-4000-e000-000000000921';
reset role;
select is(
  (select count(*) from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000921' and archived_at is null and status = 'maternity_leave'),
  0::bigint, 'archiving the period archives its days');
select throws_ok(
  $$ update public.maternity_leave_periods set archived_at = null where id = '00000000-0000-4000-e000-000000000921' $$,
  '23514', 'An archived maternity leave period can''t be restored. Record it again.', 'an archived period stays archived');

-- Her pay: the advance and the differential go on an open cutoff, and then
-- the period can't change.
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
insert into public.maternity_leave_periods (id, employee_id, starts_on, days, filed_on)
  values ('00000000-0000-4000-e000-000000000922', '00000000-0000-4000-d000-000000000921', '2031-03-03', 60, '2031-02-20');
select throws_ok(
  $$ select public.add_maternity_pay('00000000-0000-4000-e000-000000000922', '00000000-0000-4000-c000-000000000922', 63000, 2800) $$,
  '23514', 'Maternity pay goes on an open cutoff. Choose an open one.', 'pay on a locked cutoff is refused');
select lives_ok(
  $$ select public.add_maternity_pay('00000000-0000-4000-e000-000000000922', '00000000-0000-4000-c000-000000000921', 63000, 2800) $$,
  'pay on an open cutoff is added');
select results_eq(
  $$ select amount, reason, taxable from public.adjustments where employee_id = '00000000-0000-4000-d000-000000000921' and archived_at is null order by amount desc $$,
  $$ values (63000.00::numeric(12,2), 'Maternity benefit advance, maternity leave Mar 3 – May 1, 2031', false),
            (2800.00::numeric(12,2), 'Salary differential, maternity leave Mar 3 – May 1, 2031', false) $$,
  'the advance and the differential are added untaxed, naming the period');
select throws_ok(
  $$ update public.maternity_leave_periods set days = 105 where id = '00000000-0000-4000-e000-000000000922' $$,
  '23514', 'Her maternity pay is added, so this period can''t change. Correct it with an adjustment on a later cutoff.', 'a paid period can''t be changed');
select throws_ok(
  $$ update public.maternity_leave_periods set archived_at = now() where id = '00000000-0000-4000-e000-000000000922' $$,
  '23514', 'Her maternity pay is added, so this period can''t change. Correct it with an adjustment on a later cutoff.', 'a paid period can''t be archived');
select throws_ok(
  $$ select public.add_maternity_pay('00000000-0000-4000-e000-000000000922', '00000000-0000-4000-c000-000000000921', 63000, 0) $$,
  '23514', 'This maternity leave is archived or its pay is already added. Reload the page.', 'pay can''t be added twice');
select throws_ok(
  $$ update public.adjustments set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000921' and reason like 'Maternity benefit advance,%' $$,
  '23514', 'This is her maternity pay, so it can''t be removed. Correct it with another adjustment.', 'her maternity pay can''t be removed');
reset role;
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ select public.add_maternity_pay('00000000-0000-4000-e000-000000000922', '00000000-0000-4000-c000-000000000921', 63000, 0) $$,
  '23514', 'This maternity leave is archived or its pay is already added. Reload the page.', 'without Payroll Approve no period is found');
select results_eq(
  $$ select employee_id, starts_on, ends_on from public.maternity_periods_between('2031-03-01', '2031-03-15') $$,
  $$ values ('00000000-0000-4000-d000-000000000921'::uuid, '2031-03-03'::date, '2031-05-01'::date) $$,
  'Payroll View gets the live period''s dates for the payroll, not the archived one');
reset role;

select * from finish();
rollback;
