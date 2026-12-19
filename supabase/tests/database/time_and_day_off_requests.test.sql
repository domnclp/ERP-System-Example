begin;
select plan(34);

insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000251', '2031-02-01', '2031-02-15', '2031-02-15');
update public.payroll_settings set work_start = '08:00', morning_end = '12:00', afternoon_start = '13:00', work_end = '17:00', grace_minutes = 15, rest_days = '{0}';
insert into public.holidays (holiday_date, name, kind) values ('2031-02-05', 'Test holiday', 'regular');
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out) values
  ('00000000-0000-4000-d000-000000000008', '2031-02-02', 'half_day', null, null, '13:16', '17:00'),
  ('00000000-0000-4000-d000-000000000008', '2031-02-03', 'present', '08:16', '12:00', '13:00', '16:30'),
  ('00000000-0000-4000-d000-000000000008', '2031-02-04', 'present', '07:00', '12:00', '13:00', '21:34'),
  ('00000000-0000-4000-d000-000000000008', '2031-02-05', 'present', '08:00', '12:00', '13:00', '17:00'),
  ('00000000-0000-4000-d000-000000000008', '2031-02-06', 'present', '08:00', '12:00', '13:00', '17:29'),
  ('00000000-0000-4000-d000-000000000008', '2031-02-07', 'present', '07:00', '12:00', '13:00', '16:00');

create function pg_temp.decide_day(p_date date, p_decision text) returns void language sql as $$
  select public.decide_day_request(id, '00000000-0000-4000-e000-000000000251', updated_at, p_decision)
  from public.attendance_days where work_date = p_date;
$$;

create function pg_temp.decide_time(p_kind text, p_decision text, p_reason text default null, p_date date default '2031-02-03')
returns void language sql as $$
  select public.decide_time_request(id, '00000000-0000-4000-e000-000000000251', updated_at, p_kind, p_decision, p_reason)
  from public.attendance_days where work_date = p_date;
$$;

create function pg_temp.decide_overtime(p_date date, p_minutes integer, p_reason text)
returns void language sql as $$
  select public.decide_day_overtime(id, '00000000-0000-4000-e000-000000000251', updated_at, 'approved', p_minutes, p_reason)
  from public.attendance_days where work_date = p_date;
$$;

select is((select waiting from public.waiting_requests('00000000-0000-4000-e000-000000000251')), 8,
  'two days off, two late arrivals, two undertimes and two overtimes wait');
select is((select m.late from public.attendance_days d cross join public.payroll_settings s
  cross join lateral public.attendance_short_minutes(d, s) m where d.work_date = '2031-02-02'), 16,
  'an afternoon half day counts late from the afternoon start');
-- The same cases as overtimeMinutes in attendance-requests.test.ts (PAY-11).
select is(public.attendance_overtime_minutes('present', '07:30', t.time_out::time, '07:30', '17:00'), t.minutes,
  'time out ' || t.time_out || ' gives ' || t.minutes || ' minutes')
from (values ('17:14', 0), ('17:29', 0), ('17:30', 30), ('17:55', 55), ('18:29', 89)) t(time_out, minutes);
select is(public.attendance_overtime_minutes('present', t.time_in::time, '17:00', '07:30', '17:00'), t.minutes,
  'time in ' || t.time_in || ' gives ' || t.minutes || ' minutes')
from (values ('07:00', 0), ('07:10', 0), ('06:59', 31)) t(time_in, minutes);
select is(public.attendance_overtime_minutes('present', '06:00', '19:00', '07:30', '17:00'), 210, 'early and late minutes add up');
update public.attendance_days set afternoon_in = null, afternoon_out = null where work_date = '2031-02-07';
select is((select waiting from public.waiting_requests('00000000-0000-4000-e000-000000000251')), 6,
  'a day missing a session time has no overtime waiting, as on the sheet');
update public.attendance_days set afternoon_in = '13:00', afternoon_out = '16:00' where work_date = '2031-02-07';
select is((select array_agg(public.attendance_overtime_minutes(st, '06:00', '19:00', '07:30', '17:00'))
  from unnest(array['half_day', 'absent', 'leave']::public.attendance_status[]) st), array[0, 0, 0],
  'a half day, an absence and a leave have no overtime');

select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'aal', 'aal2',
  'sub', (select id from auth.users where email = 'super-admin-test@example.test'))::text, true);
set local role authenticated;

select lives_ok($$ select pg_temp.decide_time('late', 'waived', 'Road closure', '2031-02-02') $$,
  'late on a half day can be excused');
select throws_ok(
  $$ update public.attendance_days set status = 'rest_day' where work_date = '2031-02-03' $$,
  '42501', 'Reject the rest day or holiday work request to restore a rest day.', 'only a decision can set Rest day');
select throws_ok($$ select pg_temp.decide_time('late', 'waived', '  ') $$,
  '23514', 'Give a reason of up to 300 characters.', 'excusing late needs a reason');
select lives_ok($$ select pg_temp.decide_time('late', 'waived', 'Road closure') $$, 'late can be excused');
select ok((select late_decision = 'waived' and late_reason = 'Road closure' and late_decided_by = auth.uid()
  and undertime_decision is null from public.attendance_days where work_date = '2031-02-03'),
  'excusing late records the reason and leaves undertime waiting');
select throws_ok($$ select pg_temp.decide_time('undertime', 'waived') $$,
  '23514', 'Give a reason of up to 300 characters.', 'waiving undertime also needs a reason');
select lives_ok($$ select pg_temp.decide_time('undertime', 'waived', 'Clinic visit') $$, 'undertime can be waived');
select throws_ok($$ select pg_temp.decide_overtime('2031-02-04', 335, 'Inventory') $$,
  '23514', 'Enter approved minutes up to 334.', 'approval is capped at the early and late minutes');
select throws_ok($$ select pg_temp.decide_overtime('2031-02-04', 334, '') $$,
  '23514', 'Give a reason of up to 300 characters.', 'overtime approval needs a reason');
select lives_ok($$ select pg_temp.decide_overtime('2031-02-04', 334, 'Inventory') $$, 'an approver may approve the whole count');
select lives_ok($$ select pg_temp.decide_overtime('2031-02-07', 20, 'Early delivery') $$,
  'overtime can be approved on a day with undertime, and lowered');
select lives_ok($$ select pg_temp.decide_time('undertime', 'waived', 'Clinic visit', '2031-02-07') $$,
  'the undertime is decided on its own');
select pg_temp.decide_day('2031-02-02', 'rejected');
select pg_temp.decide_day('2031-02-05', 'rejected');
select ok((select status = 'rest_day' and requested_status = 'half_day' and day_decision = 'rejected'
  from public.attendance_days where work_date = '2031-02-02'), 'rejection restores the rest day');
select ok((select status = 'holiday' and requested_status = 'present' and day_decision = 'rejected'
  from public.attendance_days where work_date = '2031-02-05'), 'rejection restores the regular holiday');
select lives_ok(
  $$ insert into public.attendance_days (id, employee_id, work_date, status, note)
     select id, employee_id, work_date, status, 'Corrected note' from public.attendance_days where work_date = '2031-02-02'
     on conflict (id) do update set note = excluded.note $$,
  'a note edit on a rejected rest day still works through the sheet upsert');
select is((select count(*) from public.waiting_requests('00000000-0000-4000-e000-000000000251')), 0::bigint,
  'every decision clears its own waiting request');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review', period_end = '2031-02-14'
     where id = '00000000-0000-4000-e000-000000000251' $$,
  '42501', 'Only an open cutoff''s dates can change.', 'save period changes before entering review');

-- Picked as a half day without the afternoon (ATT-6: the day is picked by hand).
update public.attendance_days set status = 'half_day', afternoon_in = null, afternoon_out = null where work_date = '2031-02-06';
select pg_temp.decide_day('2031-02-06', 'approved');
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000251';
-- Only the server saves payslips (security week ticket 09).
reset role;
insert into public.payslips (cutoff_id, employee_id, lines, gross, net) values
  ('00000000-0000-4000-e000-000000000251', '00000000-0000-4000-d000-000000000008', '{"v":1}', 1000, 900);
set local role authenticated;
insert into public.holidays (holiday_date, name, kind) values ('2031-02-06', 'New holiday', 'special_non_working');
select is((select waiting from public.waiting_requests('00000000-0000-4000-e000-000000000251')), 1,
  'an earlier half day decision does not approve work on a new holiday');
select throws_ok(
  $$ update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-e000-000000000251' $$,
  '23514', '1 request is still waiting. Process it under Attendance.', 'approval rechecks requests added during review');
update public.cutoffs set status = 'open', status_note = 'Process new holiday work'
where id = '00000000-0000-4000-e000-000000000251';
select lives_ok($$ select pg_temp.decide_day('2031-02-06', 'approved') $$, 'the new kind of work can be approved');
select is((select count(*) from public.waiting_requests('00000000-0000-4000-e000-000000000251')), 0::bigint,
  'the cutoff can proceed with the new rest day or holiday work approval');

select * from finish();
rollback;
