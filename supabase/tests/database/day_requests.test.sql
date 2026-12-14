begin;
select plan(18);
-- These cases were written for an 08:00 start; pin it so a 08:00 arrival isn't late.
update public.payroll_settings set work_start = '08:00';

create function pg_temp.act_as(p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', (select id from auth.users where email = p_email),
      'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

create function pg_temp.decide(p_decision text, p_replacement public.attendance_status default null)
returns void language sql as $$
  select public.decide_day_request(id, '00000000-0000-4000-e000-000000000201',
    updated_at, p_decision, p_replacement)
  from public.attendance_days where id = '00000000-0000-4000-e000-000000000202';
$$;

update public.admin_accounts set archived_at = null, role_id = (select id from public.roles where name = 'Admin')
where email = 'admin-test@example.test';

insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000201', '2031-02-01', '2031-02-15', '2031-02-15');
insert into public.attendance_days (id, employee_id, work_date, status, morning_in, morning_out) values
  ('00000000-0000-4000-e000-000000000202', '00000000-0000-4000-d000-000000000008',
   '2031-02-05', 'half_day', '08:00', '12:00');

select is((select waiting from public.waiting_requests('00000000-0000-4000-e000-000000000201')), 1,
  'a half day waits on entry');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000201' $$,
  '23514', '1 request is still waiting. Process it under Attendance.', 'a waiting request blocks review');

select pg_temp.act_as('admin-test@example.test');
select throws_ok($$ select pg_temp.decide('approved') $$,
  '42501', 'Deciding a request needs Attendance Approve.', 'an editor cannot decide');
select throws_ok($$ update public.attendance_days set day_decision = 'approved' where id = '00000000-0000-4000-e000-000000000202' $$,
  '42501', 'Use the request actions to decide this day.', 'an editor cannot write the decision column');
reset role;

select set_config('request.jwt.claims', '', true);
insert into public.roles (id, name) values ('00000000-0000-4000-e000-000000000203', 'Requests test approver');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-e000-000000000203', 'attendance', 'view'),
  ('00000000-0000-4000-e000-000000000203', 'attendance', 'approve'),
  -- Bale stays Payroll (S5).
  ('00000000-0000-4000-e000-000000000203', 'payroll', 'view'),
  ('00000000-0000-4000-e000-000000000203', 'payroll', 'approve');
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000203'
  where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select lives_ok($$ select pg_temp.decide('rejected', 'absent') $$, 'an approver can reject and save a replacement');
select ok(
  (select day_decision = 'rejected' and requested_status = 'half_day' and status = 'absent' and morning_in is null
    and day_decided_by = auth.uid() and day_decided_at is not null and entered_by is null
   from public.attendance_days where id = '00000000-0000-4000-e000-000000000202'),
  'rejection keeps the original kind and entry author, and the server records the decision');
select is((select count(*) from public.waiting_requests('00000000-0000-4000-e000-000000000201')), 0::bigint,
  'a decided replacement does not wait');
reset role;
select pg_temp.act_as('super-admin-test@example.test');
update public.attendance_days set note = 'Corrected note' where id = '00000000-0000-4000-e000-000000000202';
select is((select day_decision from public.attendance_days where id = '00000000-0000-4000-e000-000000000202'),
  'rejected', 'editing a note preserves the decision');

select pg_temp.decide('undo');
select ok(
  (select day_decision is null and status = 'half_day' and morning_in = '08:00'
     and day_decided_by = auth.uid() and day_decided_at is not null
   from public.attendance_days where id = '00000000-0000-4000-e000-000000000202'),
  'undo restores the original request and records who undid it');

select pg_temp.decide('approved');
update public.attendance_days set morning_out = '12:05' where id = '00000000-0000-4000-e000-000000000202';
select ok(
  (select day_decision is null and day_decided_at is null from public.attendance_days
   where id = '00000000-0000-4000-e000-000000000202'),
  'changing a time clears the decision');
select lives_ok($$ select pg_temp.decide('approved') $$, 'the corrected day can be approved');
reset role;
select set_config('request.jwt.claims', '', true);
select lives_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000201' $$,
  'the cutoff can go to review after its request is decided');
select pg_temp.act_as('super-admin-test@example.test');
select throws_ok($$ select pg_temp.decide('undo') $$, '23514', 'This cutoff is no longer Open.',
  'decisions are fixed once the cutoff goes to review');
reset role;

select set_config('request.jwt.claims', '', true);
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000204', '2031-03-01', '2031-03-15', '2031-03-17');
insert into public.cash_advances (id, cutoff_id, employee_id, days) values
  ('00000000-0000-4000-e000-000000000205', '00000000-0000-4000-e000-000000000204',
   '00000000-0000-4000-d000-000000000008', 1.5);

select throws_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000204' $$,
  '23514', '1 request is still waiting. Process it under Attendance.', 'a waiting cash advance blocks review');
set local role authenticated;
select throws_ok(
  $$ select public.decide_cash_advance('00000000-0000-4000-e000-000000000205',
    '00000000-0000-4000-e000-000000000204', now(), 'rejected') $$,
  '42501', 'Deciding a request needs Payroll Approve.', 'cash advance decisions require Payroll Approve');
reset role;

select pg_temp.act_as('admin-test@example.test');
select lives_ok(
  $$ select public.decide_cash_advance(id, cutoff_id, updated_at, 'rejected')
    from public.cash_advances where id = '00000000-0000-4000-e000-000000000205' $$,
  'an approve-only admin can reject a cash advance');
select ok(
  (select decision = 'rejected' and decided_by = auth.uid() and decided_at is not null
    from public.cash_advances where id = '00000000-0000-4000-e000-000000000205'),
  'the server records the decision author and time');
reset role;
select set_config('request.jwt.claims', '', true);
select lives_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000204' $$,
  'a rejected advance does not block review');

select * from finish();
rollback;
