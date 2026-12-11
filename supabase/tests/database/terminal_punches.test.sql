-- The face terminal's punches fill attendance by window and are kept once (ATT-11).
begin;
select plan(12);

insert into public.cutoffs (id, period_start, period_end, pay_day, pay_month, half) values
  ('00000000-0000-4000-e000-000000000201', '2032-01-01', '2032-01-15', '2032-01-15', '2032-01-01', 'first'),
  ('00000000-0000-4000-e000-000000000202', '2032-01-16', '2032-01-30', '2032-01-30', '2032-02-01', 'first');
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000202';
-- Edgar (AEP-2021-003) already has a day entered by hand.
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, source) values
  ('00000000-0000-4000-d000-000000000009', '2032-01-05', 'present', '08:00', '12:00', 'manual');

set local role authenticated;
select throws_ok(
  $$ select public.record_terminal_punches('SN1', '[]') $$,
  '42501', null, 'a signed-in user cannot record terminal punches');
select is_empty($$ select 1 from public.terminal_punches where device_sn = 'SN1' $$, 'a user without Payroll View reads no punches');
reset role;

set local role service_role;
select is(
  public.record_terminal_punches('SN1', '[
    {"terminal_id":"2022001","work_date":"2032-01-05","punch_time":"07:50:00","slot":"morning_in"},
    {"terminal_id":"2022001","work_date":"2032-01-05","punch_time":"07:45:00","slot":"morning_in"},
    {"terminal_id":"2022001","work_date":"2032-01-05","punch_time":"12:05:00","slot":"morning_out"},
    {"terminal_id":"2022001","work_date":"2032-01-05","punch_time":"10:00:00","slot":null},
    {"terminal_id":"9999999","work_date":"2032-01-05","punch_time":"07:40:00","slot":"morning_in"},
    {"terminal_id":"2021003","work_date":"2032-01-05","punch_time":"07:30:00","slot":"morning_in"}
  ]'),
  6, 'every new punch is kept');
select is(
  public.record_terminal_punches('SN1',
    '[{"terminal_id":"2022001","work_date":"2032-01-05","punch_time":"07:50:00","slot":"morning_in"}]'),
  0, 'a punch sent again is kept once');
reset role;

select results_eq(
  $$ select morning_in::text, morning_out::text, source::text from public.attendance_days
     where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2032-01-05' and archived_at is null $$,
  $$ values ('07:45:00', '12:05:00', 'terminal') $$,
  'the earliest time in and latest time out fill a terminal day');
select is(
  (select morning_in::text from public.attendance_days
    where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2032-01-05' and archived_at is null),
  '08:00:00', 'a day entered by hand is not overwritten');
select results_eq(
  $$ select terminal_id, problem from public.terminal_punches where device_sn = 'SN1' and not used order by terminal_id, punch_time $$,
  $$ values ('2021003', 'The day was entered by hand or imported.'),
            ('2022001', 'Outside the punch windows.'),
            ('9999999', 'No employee has this terminal ID.') $$,
  'a punch that cannot be used is kept with the reason');

set local role service_role;
select public.record_terminal_punches('SN1',
  '[{"terminal_id":"2022001","work_date":"2032-01-20","punch_time":"17:05:00","slot":"afternoon_out"}]');
reset role;
select is(
  (select problem from public.terminal_punches where device_sn = 'SN1' and punch_time = '17:05'),
  'The day''s cutoff is past Open.', 'a punch for a cutoff past Open is kept but not used');

-- An admin types Paolo's afternoon time in on his terminal day; the sheet saves it as entered by hand.
update public.attendance_days set afternoon_in = '13:00', source = 'manual', status = 'present'
where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2032-01-05' and archived_at is null;
set local role service_role;
select public.record_terminal_punches('SN1', '[
  {"terminal_id":"2022001","work_date":"2032-01-05","punch_time":"12:55:00","slot":"afternoon_in"},
  {"terminal_id":"2022001","work_date":"2032-01-05","punch_time":"17:03:00","slot":"afternoon_out"},
  {"terminal_id":"2022001","work_date":"2032-01-05","punch_time":"12:10:00","slot":"morning_out"}
]');
reset role;
select results_eq(
  $$ select morning_in::text, morning_out::text, afternoon_in::text, afternoon_out::text from public.attendance_days
     where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2032-01-05' and archived_at is null $$,
  $$ values ('07:45:00', '12:10:00', '13:00:00', '17:03:00') $$,
  'later punches fill empty times and move punched ones, and a typed time stays');
select is(
  (select problem from public.terminal_punches where device_sn = 'SN1' and punch_time = '12:55'),
  'The time was typed by hand.', 'a punch for a typed time is kept with the reason');

-- The terminal writes no days for field staff (D13). Ricardo (AEP-2018-001) is a Driver.
set local role service_role;
select public.record_terminal_punches('SN1',
  '[{"terminal_id":"2018001","work_date":"2032-01-06","punch_time":"07:30:00","slot":"morning_in"}]');
reset role;
select results_eq(
  $$ select used, problem from public.terminal_punches where device_sn = 'SN1' and terminal_id = '2018001' $$,
  $$ values (false, 'Field staff') $$, 'a field-staff punch is kept unused with "Field staff"');
select is_empty(
  $$ select 1 from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000014' and work_date = '2032-01-06' $$,
  'and writes no day');

select * from finish();
rollback;
