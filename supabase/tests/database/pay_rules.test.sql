-- PAY-11, PAY-13 and PAY-14 as settled on 2026-11-11: undertime decisions need
-- Payroll Approve and an Open cutoff, and clear when the day changes; night
-- differential never goes below 10%; adjustments keep their Taxable tick.
begin;
select plan(11);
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

update public.admin_accounts set archived_at = null, role_id = (select id from public.roles where name = 'Admin')
where email = 'admin-test@example.test';
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000201', '2031-02-01', '2031-02-15', '2031-02-15');
insert into public.attendance_days (id, employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out) values
  ('00000000-0000-4000-e000-000000000202', '00000000-0000-4000-d000-000000000008', '2031-02-03', 'present', '08:00', '12:00', '13:00', '16:00');

create function pg_temp.decide_undertime(p_decision text, p_reason text default null)
returns void language sql as $$
  select public.decide_time_request(id, '00000000-0000-4000-e000-000000000201',
    updated_at, 'undertime', p_decision, p_reason)
  from public.attendance_days where id = '00000000-0000-4000-e000-000000000202';
$$;

-- The Admin role has Attendance Edit but not Approve.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ select pg_temp.decide_undertime('with_deduction') $$,
  '42501', 'Deciding a request needs Attendance Approve.', 'Admin cannot decide undertime');
select throws_ok(
  $$ update public.attendance_days set undertime_decision = 'with_deduction' where id = '00000000-0000-4000-e000-000000000202' $$,
  '42501', 'Use the request actions to decide late or undertime.', 'nor by writing the column');
select throws_ok($$ update public.payroll_settings set night_differential_percent = 9 $$, '23514', null, 'night differential is at least 10%');
select lives_ok($$ update public.payroll_settings set night_differential_percent = 12.5 $$, 'Admin (Payroll Edit) can raise the night differential');
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, taxable)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000201', 500, 'Back pay', true) $$,
  'an adjustment can be ticked Taxable');
select ok(
  (select taxable from public.adjustments where reason = 'Back pay' and cutoff_id = '00000000-0000-4000-e000-000000000201')
  and not (select column_default::boolean from information_schema.columns where table_name = 'adjustments' and column_name = 'taxable'),
  'the tick is saved, and off by default');
reset role;

-- The Super Admin approves; who and when come from the server.
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok($$ select pg_temp.decide_undertime('with_deduction') $$, 'an approver can approve undertime');
select ok(
  (select undertime_decision = 'with_deduction' and undertime_decided_by = auth.uid() and undertime_decided_at is not null
     from public.attendance_days where id = '00000000-0000-4000-e000-000000000202'),
  'the decision records who and when');
reset role;

-- Changing the times clears it: the decision was made on the old times.
select pg_temp.act_as('admin-test@example.test', 'aal2');
update public.attendance_days set afternoon_out = '15:30' where id = '00000000-0000-4000-e000-000000000202';
select ok(
  (select undertime_decision is null and undertime_decided_by is null and undertime_decided_at is null
     from public.attendance_days where id = '00000000-0000-4000-e000-000000000202'),
  'changing the times clears the decision');
update public.attendance_days set note = 'Left for a clinic visit' where id = '00000000-0000-4000-e000-000000000202';
reset role;
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select pg_temp.decide_undertime('not_approved');
reset role;

-- Past Open, the decision is fixed with the rest of the attendance.
select set_config('request.jwt.claims', '', true);
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000201';
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select throws_ok(
  $$ select pg_temp.decide_undertime('undo') $$,
  '23514', 'This cutoff is no longer Open.', 'no deciding once the cutoff is past Open');
reset role;
select ok(
  (select undertime_decision = 'not_approved' from public.attendance_days where id = '00000000-0000-4000-e000-000000000202'),
  'the last decision stays');

select * from finish();
rollback;
