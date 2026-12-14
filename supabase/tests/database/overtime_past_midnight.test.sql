-- A next-day time out (ATT-6, PAY-11, PAY-13): the afternoon time out can be
-- after midnight with the Next day tick, up to 07:00. It has no undertime and
-- counts overtime across midnight, the same as overtimeMinutes in TypeScript.
begin;
select plan(10);

insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000401', '2031-03-01', '2031-03-15', '2031-03-15');
update public.payroll_settings set work_start = '07:30', morning_end = '12:00', afternoon_start = '13:00', work_end = '17:00', rest_days = '{0}';

create function pg_temp.add(p_date date, p_out time, p_next_day boolean) returns void language sql as $$
  insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, ends_next_day)
  values ('00000000-0000-4000-d000-000000000008', p_date, 'present', '07:30', '12:00', '13:00', p_out, p_next_day);
$$;

select lives_ok($$ select pg_temp.add('2031-03-03', '07:00', true) $$, 'a next-day time out of 07:00 is accepted');
select throws_ok($$ select pg_temp.add('2031-03-04', '07:01', true) $$, '23514', null, 'a next-day time out of 07:01 is refused');
select throws_ok($$ select pg_temp.add('2031-03-04', '06:30', false) $$, '23514', null,
  'a time out earlier than the time in is refused without the tick');

select pg_temp.add('2031-03-04', '06:30', true);
select is((select m.undertime from public.attendance_days d cross join public.payroll_settings s
  cross join lateral public.attendance_short_minutes(d, s) m where d.work_date = '2031-03-04'), 0,
  'a next-day time out has no undertime');
select is(public.attendance_overtime_minutes('present', '07:30', '06:30', '07:30', '17:00', true), 810,
  'Employee A, 07:30 to 06:30 the next day: 810 minutes of overtime');

-- The next day can't start before a next-day time out, so no minute counts twice.
select pg_temp.add('2031-03-10', '06:30', true);
select throws_ok($$ insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out)
  values ('00000000-0000-4000-d000-000000000008', '2031-03-11', 'present', '06:00', '12:00', '13:00', '17:00') $$,
  '23514', 'A next-day time out must be before the next day''s time in.', 'the next day starting before a next-day time out is refused');
select lives_ok($$ insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out)
  values ('00000000-0000-4000-d000-000000000008', '2031-03-11', 'present', '06:30', '12:00', '13:00', '17:00') $$,
  'the next day can start at the next-day time out');
select throws_ok($$ update public.attendance_days set afternoon_out = '06:45'
  where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2031-03-10' $$,
  '23514', 'A next-day time out must be before the next day''s time in.', 'moving a next-day time out past the next day''s time in is refused');

select set_config('request.jwt.claims',
  json_build_object('sub', (select id from auth.users where email = 'super-admin-test@example.test'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
create function pg_temp.approve(p_minutes integer) returns void language sql as $$
  select public.decide_day_overtime(id, '00000000-0000-4000-e000-000000000401', updated_at, 'approved', p_minutes, 'Inventory')
  from public.attendance_days where work_date = '2031-03-04';
$$;
select throws_ok($$ select pg_temp.approve(811) $$, '23514', 'Enter approved minutes up to 810.', 'the approval stops at the count');
select lives_ok($$ select pg_temp.approve(810) $$, 'the whole count can be approved');

select * from finish();
rollback;
