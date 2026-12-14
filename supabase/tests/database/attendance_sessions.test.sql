-- Two sessions a day (attendance-sessions tickets 02, 03, 05, 07): the database
-- works out an imported day from its morning and afternoon times, keeps a day
-- picked by hand (ATT-6, 2026-11-20), counts late and undertime per session, and
-- turns a worked-out half day down only as Absent.
begin;
select plan(20);

insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000301', '2031-01-01', '2031-01-15', '2031-01-15');

create function pg_temp.day(p_date date) returns public.attendance_days
language sql as $$
  select * from public.attendance_days
  where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = p_date and archived_at is null
$$;

-- The same days as the Vitest cases for fromSessions and sessionMinutes, imported.
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source) values
  ('00000000-0000-4000-d000-000000000008', '2031-01-06', 'present', '07:30', '12:00', '13:00', '17:00', 'import'),
  ('00000000-0000-4000-d000-000000000008', '2031-01-07', 'present', '07:30', '12:00', null, null, 'import'),
  ('00000000-0000-4000-d000-000000000008', '2031-01-08', 'present', null, null, '13:20', '17:00', 'import'),
  ('00000000-0000-4000-d000-000000000008', '2031-01-09', 'present', '07:30', '12:00', '13:00', null, 'import'),
  ('00000000-0000-4000-d000-000000000008', '2031-01-02', 'present', '07:50', '12:00', '13:20', '14:00', 'import'),
  ('00000000-0000-4000-d000-000000000008', '2031-01-03', 'present', '10:30', '12:00', '13:00', '17:00', 'import');

select ok((select status = 'present' from pg_temp.day('2031-01-06')), 'both sessions worked: present');
select ok((select status = 'half_day' from pg_temp.day('2031-01-07')), 'Pedro worked the morning only: a half day');
select ok((select status = 'half_day' from pg_temp.day('2031-01-08')), 'Ana worked the afternoon only: a half day');
select ok((select status = 'present' from pg_temp.day('2031-01-09')),
  'Maria has no afternoon time out: present, missing a time, never a half day');

insert into public.attendance_days (employee_id, work_date, status) values
  ('00000000-0000-4000-d000-000000000008', '2031-01-13', 'half_day');
select ok((select status = 'half_day' from pg_temp.day('2031-01-13')),
  'a half day picked by hand with no times stays a half day');

update public.attendance_days set status = 'absent'
  where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2031-01-06';
select ok((select status = 'absent' and num_nonnulls(morning_in, morning_out, afternoon_in, afternoon_out) = 0 from pg_temp.day('2031-01-06')),
  'an absence keeps no session times');

-- Picked by hand (ATT-6, 2026-11-20): the pick holds and the times only measure.
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, source) values
  ('00000000-0000-4000-d000-000000000008', '2031-01-10', 'present', '07:30', '12:00', 'manual'),
  ('00000000-0000-4000-d000-000000000008', '2031-01-15', 'half_day', '07:45', '12:00', 'manual');
select ok((select status = 'present' from pg_temp.day('2031-01-10')),
  'Present picked by hand with the afternoon empty stays Present, missing a time');
select ok((select status = 'half_day' from pg_temp.day('2031-01-15')),
  'a half day picked by hand with the morning times stays a half day');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source)
     values ('00000000-0000-4000-d000-000000000008', '2031-01-14', 'half_day', '07:30', '12:00', '13:00', '17:00', 'manual') $$,
  '23514', 'A half day has one session. Clear the other session''s times or pick Present.',
  'a half day with both sessions is refused');

select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out)
     values ('00000000-0000-4000-d000-000000000008', '2031-01-14', 'present', '12:00', '07:30') $$,
  '23514', null, 'a session can''t end before it starts');

-- Holidays (ATT-6, 2026-11-20): nobody is Absent on a special non-working day or a regular holiday.
insert into public.holidays (holiday_date, name, kind) values
  ('2031-01-01', 'Test Holiday', 'regular'), ('2031-01-11', 'Test Special Day', 'special_non_working');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000008', '2031-01-11', 'absent') $$,
  '23514', 'A special non-working day is no work, no pay. Leave it Not worked.', 'no Absent on a special non-working day');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000008', '2031-01-01', 'absent') $$,
  '23514', null, 'no Absent on a regular holiday');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out)
     values ('00000000-0000-4000-d000-000000000008', '2031-01-11', 'present', '07:30', '12:00', '13:00', '17:00') $$,
  'work on a special non-working day is still Present');

-- Late and undertime by session (ticket 03).
create function pg_temp.short(p_date date) returns text
language sql as $$
  select m.late || '/' || m.undertime from public.attendance_days d, public.payroll_settings s,
    lateral public.attendance_short_minutes(d, s) m
  where d.employee_id = '00000000-0000-4000-d000-000000000008' and d.work_date = p_date and d.archived_at is null
$$;
select is(pg_temp.short('2031-01-02'), '40/165', 'late in both sessions adds up; leaving at 14:00 leaves out the 15:00 break');
select is(pg_temp.short('2031-01-03'), '165/0', 'in at 10:30 leaves out the 10:00 break');
select is(pg_temp.short('2031-01-07'), '0/0', 'Pedro, morning only: no undertime for the missed afternoon');
select is(pg_temp.short('2031-01-08'), '20/0', 'Ana, afternoon only in at 13:20: 20 minutes late');

-- Turning down a worked-out half day (ticket 05): Absent only, and Undo puts the sessions back.
select set_config('request.jwt.claims',
  json_build_object('sub', (select id from auth.users where email = 'super-admin-test@example.test'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
select throws_ok(
  $$ select public.decide_day_request(d.id, '00000000-0000-4000-e000-000000000301', d.updated_at, 'rejected', 'present') from pg_temp.day('2031-01-07') d $$,
  '23514', null, 'a half day from the times can''t be turned down as Present');
select lives_ok(
  $$ select public.decide_day_request(d.id, '00000000-0000-4000-e000-000000000301', d.updated_at, 'rejected', 'absent') from pg_temp.day('2031-01-07') d $$,
  'it can be turned down as Absent');
select public.decide_day_request(d.id, '00000000-0000-4000-e000-000000000301', d.updated_at, 'undo') from pg_temp.day('2031-01-07') d;
select ok((select status = 'half_day' and (morning_in, morning_out) = ('07:30'::time, '12:00'::time) from pg_temp.day('2031-01-07')),
  'undo puts the half day back with its morning times');

select * from finish();
rollback;
