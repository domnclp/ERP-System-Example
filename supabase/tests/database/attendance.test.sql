-- Attendance, cash advances and overtime (payroll phase 3): access and rules.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(12);
-- These cases were written for an 08:00 start; pin it so a 08:00 arrival isn't late.
update public.payroll_settings set work_start = '08:00';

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
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000001', '2031-01-01', '2031-01-15', '2031-01-15'),
  ('00000000-0000-4000-e000-000000000002', '2031-01-16', '2031-01-31', '2031-01-31');

set local role anon;
select throws_ok($$ select count(*) from public.attendance_days $$, '42501', null, 'signed-out visitors cannot read attendance');
reset role;

-- The Admin role: Payroll and Attendance View, Create, Edit; no Approve, no Delete.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out)
     values ('00000000-0000-4000-d000-000000000008', '2031-01-02', 'present', '08:10', '12:00', '13:00', '17:00') $$,
  'Admin can enter a day');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status)
     values ('00000000-0000-4000-d000-000000000008', '2031-01-02', 'absent') $$,
  '23505', null, 'one entry per employee per day');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out)
     values ('00000000-0000-4000-d000-000000000009', '2031-01-02', 'present', '11:00', '08:00') $$,
  '23514', null, 'time out must be after time in');
-- An absence never keeps times: the sessions trigger clears any that come with it.
-- In a savepoint, so the absence (a waiting request) doesn't block the review below.
savepoint absence;
insert into public.attendance_days (employee_id, work_date, status, morning_in)
  values ('00000000-0000-4000-d000-000000000009', '2031-01-03', 'absent', '08:00');
select ok(
  (select morning_in is null from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2031-01-03'),
  'an absence has no times');
rollback to savepoint absence;
select throws_ok(
  $$ update public.attendance_days set excused = true where work_date = '2031-01-02' $$,
  '42501', 'Use the request actions to decide late or undertime.', 'the old excuse flag cannot be set directly');
select lives_ok(
  $$ insert into public.cash_advances (employee_id, cutoff_id, days) values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000001', 1.5) $$,
  'Admin can add a cash advance');
select throws_ok(
  $$ insert into public.overtime (employee_id, work_date, minutes, reason) values ('00000000-0000-4000-d000-000000000008', '2031-01-02', 90, 'Late delivery') $$,
  '42501', null, 'the old overtime table is read-only');
select throws_ok($$ delete from public.attendance_days $$, '42501', null, 'nobody can hard-delete attendance');
reset role;

-- Decide the advance before review.
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select public.decide_cash_advance(id, cutoff_id, updated_at, 'approved')
from public.cash_advances where cutoff_id = '00000000-0000-4000-e000-000000000001';
reset role;

-- Once a cutoff is past Open, its attendance and cash advances are fixed.
select set_config('request.jwt.claims', '', true);
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000001';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.attendance_days set note = 'changed' where work_date = '2031-01-02' $$,
  '42501', null, 'attendance in a cutoff past Open is fixed');
select throws_ok(
  $$ insert into public.cash_advances (employee_id, cutoff_id, days) values ('00000000-0000-4000-d000-000000000009', '00000000-0000-4000-e000-000000000001', 1) $$,
  '42501', null, 'no new cash advance in a cutoff past Open');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000008', '2031-01-20', 'absent') $$,
  'the next, open cutoff still takes entries');
reset role;

select * from finish();
rollback;
