-- Field-day overtime (ATT-6, PAY-11, D10): every minute past time in + 480,
-- with no cut-offs, the same as overtimeMinutes in TypeScript. The overtime
-- decision takes its maximum from that count.
begin;
select plan(10);

insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000601', '2031-05-01', '2031-05-15', '2031-05-15');
update public.payroll_settings set work_start = '07:30', morning_end = '12:00', afternoon_start = '13:00', work_end = '17:00', rest_days = '{0}';

-- The same cases as src/lib/attendance-requests.test.ts.
select is(public.attendance_overtime_minutes('present', '06:00', '17:00', '07:30', '17:00', false, true), 180, '06:00–17:00 has 180 minutes');
select is(public.attendance_overtime_minutes('present', '07:00', '15:00', '07:30', '17:00', false, true), 0, '07:00–15:00 has none');
select is(public.attendance_overtime_minutes('present', '07:00', '15:01', '07:30', '17:00', false, true), 1, '07:00–15:01 has 1 minute');
select is(public.attendance_overtime_minutes('present', '20:00', '07:00', '07:30', '17:00', true, true), 180, '20:00–07:00 the next day has 180 minutes');
select is(public.attendance_overtime_minutes('half_day', '06:00', '17:00', '07:30', '17:00', false, true), 0, 'a field half day has none');
select is(public.attendance_overtime_minutes('present', '06:00', '19:00', '07:30', '17:00'), 210, 'an office day counts as before');

-- Ricardo (AEP-2018-001) is a Driver, so his day is a field day.
insert into public.attendance_days (employee_id, work_date, status, morning_in, afternoon_out)
values ('00000000-0000-4000-d000-000000000014', '2031-05-05', 'present', '06:00', '17:00');
select is((select waiting from public.waiting_requests('00000000-0000-4000-e000-000000000601')
  where employee_id = '00000000-0000-4000-d000-000000000014'), 1, 'the field day''s overtime waits for a decision');

select set_config('request.jwt.claims',
  json_build_object('sub', (select id from auth.users where email = 'super-admin-test@example.test'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
create function pg_temp.approve(p_minutes integer) returns void language sql as $$
  select public.decide_day_overtime(id, '00000000-0000-4000-e000-000000000601', updated_at, 'approved', p_minutes, 'Long trip')
  from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000014' and work_date = '2031-05-05';
$$;
select throws_ok($$ select pg_temp.approve(181) $$, '23514', 'Enter approved minutes up to 180.', 'the approval stops at the field-day count');
select lives_ok($$ select pg_temp.approve(180) $$, 'the whole count can be approved');
select is((select overtime_minutes from public.attendance_days
  where employee_id = '00000000-0000-4000-d000-000000000014' and work_date = '2031-05-05'), 180, 'the approved minutes are saved');

select * from finish();
rollback;
