-- A field day (ATT-6, PAY-13): a day typed for field staff has one time in
-- (morning_in) and one time out (afternoon_out), no late, and undertime short
-- of the paid minutes, the same as sessionMinutes in TypeScript. The flag is
-- set on insert and stays after the designation changes (D15).
begin;
select plan(19);

insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000501', '2031-04-01', '2031-04-15', '2031-04-15');
-- The draft schedule: 480 paid minutes.
update public.payroll_settings set work_start = '07:30', morning_end = '12:00', afternoon_start = '13:00', work_end = '17:00',
  morning_break_start = '10:00', morning_break_end = '10:15', afternoon_break_start = '15:00', afternoon_break_end = '15:15', rest_days = '{0}';

-- Ricardo (AEP-2018-001) is a Driver.
create function pg_temp.add(p_date date, p_status public.attendance_status, p_in time, p_out time, p_next_day boolean default false) returns void language sql as $$
  insert into public.attendance_days (employee_id, work_date, status, morning_in, afternoon_out, ends_next_day)
  values ('00000000-0000-4000-d000-000000000014', p_date, p_status, p_in, p_out, p_next_day);
$$;
create function pg_temp.short(p_date date) returns table(late integer, undertime integer) language sql as $$
  select m.late, m.undertime from public.attendance_days d cross join public.payroll_settings s
  cross join lateral public.attendance_short_minutes(d, s) m
  where d.employee_id = '00000000-0000-4000-d000-000000000014' and d.work_date = p_date and d.archived_at is null;
$$;

select pg_temp.add('2031-04-01', 'present', '07:00', '15:00');
select is((select field_day from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000014' and work_date = '2031-04-01'),
  true, 'a day for a Driver saves as a field day');
select is((select field_day from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000008' limit 1),
  false, 'a Laborer''s days are office days');

select throws_ok($$ insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_out)
  values ('00000000-0000-4000-d000-000000000014', '2031-04-02', 'present', '07:00', '12:00', '15:00') $$,
  '23514', null, 'a field day with the morning time out filled is refused');
select lives_ok($$ select pg_temp.add('2031-04-02', 'present', '14:00', '22:00') $$, 'a 14:00 time in is accepted');
select throws_ok($$ select pg_temp.add('2031-04-03', 'present', '14:00', '13:00') $$, '23514', null,
  'a time out before the time in is refused without Next day');
select lives_ok($$ select pg_temp.add('2031-04-03', 'present', '23:00', '07:00', true) $$, 'a next-day 07:00 time out is accepted');
select throws_ok($$ select pg_temp.add('2031-04-04', 'present', '23:00', '07:01', true) $$, '23514', null, 'a next-day 07:01 time out is refused');

-- The same cases as src/lib/attendance.test.ts.
select pg_temp.add('2031-04-04', 'present', '08:00', '14:00');
select lives_ok($$ select pg_temp.add('2031-04-05', 'half_day', '08:00', '11:00') $$, 'a field half day has a time in and a time out');
select pg_temp.add('2031-04-07', 'present', '20:00', '03:00', true);
select results_eq($$ select * from pg_temp.short('2031-04-01') $$, $$ values (0, 0) $$, '07:00–15:00 has no undertime');
select results_eq($$ select * from pg_temp.short('2031-04-02') $$, $$ values (0, 0) $$, '14:00–22:00 has no late');
select results_eq($$ select * from pg_temp.short('2031-04-04') $$, $$ values (0, 120) $$, '08:00–14:00 has 120 minutes of undertime');
select results_eq($$ select * from pg_temp.short('2031-04-05') $$, $$ values (0, 60) $$, 'a half day 08:00–11:00 has 60 minutes against 240');
select results_eq($$ select * from pg_temp.short('2031-04-07') $$, $$ values (0, 60) $$, '20:00–03:00 the next day has 60 minutes');

-- Fill in present days gives a driver the start + 8 hours (07:30–15:30) and an office employee the schedule (D17).
select public.fill_present_days(array['2031-04-08']::date[]);
select results_eq($$ select morning_in, morning_out, afternoon_in, afternoon_out, field_day from public.attendance_days
  where employee_id = '00000000-0000-4000-d000-000000000014' and work_date = '2031-04-08' $$,
  $$ values ('07:30'::time, null::time, null::time, '15:30'::time, true) $$, 'Fill in present days writes 07:30–15:30 for a driver');
select results_eq($$ select morning_in, morning_out, afternoon_in, afternoon_out, field_day from public.attendance_days
  where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2031-04-08' $$,
  $$ values ('07:30'::time, '12:00'::time, '13:00'::time, '17:00'::time, false) $$, 'and the schedule for an office employee');

-- A later start moves a driver's fill with it: 08:00–16:00.
update public.payroll_settings set work_start = '08:00';
select public.fill_present_days(array['2031-04-11']::date[]);
select results_eq($$ select morning_in, afternoon_out, ends_next_day from public.attendance_days
  where employee_id = '00000000-0000-4000-d000-000000000014' and work_date = '2031-04-11' $$,
  $$ values ('08:00'::time, '16:00'::time, false) $$, 'Fill in present days follows the schedule start for a driver');
update public.payroll_settings set work_start = '07:30';

-- An imported field trip, re-imported below after the move.
select public.import_attendance_days('00000000-0000-4000-e000-000000000501',
  '[{"line": 2, "employee_id": "00000000-0000-4000-d000-000000000014", "work_date": "2031-04-09", "morning_in": "20:00", "afternoon_out": "05:00"}]');

-- Ricardo moves to Laborer: his saved days stay field days, even when edited.
update public.employees set department_id = '00000000-0000-4000-b000-000000000005', job_designation_id = '00000000-0000-4000-b100-000000000054'
  where id = '00000000-0000-4000-d000-000000000014';
update public.attendance_days set afternoon_out = '14:30'
  where employee_id = '00000000-0000-4000-d000-000000000014' and work_date = '2031-04-04';
select is((select field_day from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000014' and work_date = '2031-04-04'),
  true, 'a field day stays one after the designation changes');

select results_eq($$ select added, updated, skipped from public.import_attendance_days('00000000-0000-4000-e000-000000000501', '[
    {"line": 2, "employee_id": "00000000-0000-4000-d000-000000000014", "work_date": "2031-04-09", "morning_in": "21:00", "afternoon_out": "04:00"},
    {"line": 3, "employee_id": "00000000-0000-4000-d000-000000000014", "work_date": "2031-04-10", "morning_in": "07:30", "morning_out": "12:00", "afternoon_in": "13:00", "afternoon_out": "17:00"}
  ]') $$, $$ values (1, 1, '{}'::integer[]) $$, 'a re-import after the move keeps the saved field day and adds an office day');
select results_eq($$ select work_date, field_day, ends_next_day from public.attendance_days
  where employee_id = '00000000-0000-4000-d000-000000000014' and work_date in ('2031-04-09', '2031-04-10') order by 1 $$,
  $$ values ('2031-04-09'::date, true, true), ('2031-04-10', false, false) $$, 'the saved day stays a next-day field day');

select * from finish();
rollback;
