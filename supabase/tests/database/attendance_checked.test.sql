-- Marking a day checked (ATT-8): who and when come from the server, the mark
-- needs Payroll Edit, and changing the day clears it.
begin;
select plan(8);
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
  ('00000000-0000-4000-e000-000000000101', '2031-01-01', '2031-01-15', '2031-01-15');
insert into public.attendance_days (id, employee_id, work_date, status) values
  ('00000000-0000-4000-e000-000000000102', '00000000-0000-4000-d000-000000000008', '2031-01-07', 'present');

-- The Admin role has Payroll Edit.
select pg_temp.act_as('admin-test@example.test', 'aal2');

select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, checked_at, checked_by)
     values ('00000000-0000-4000-d000-000000000008', '2031-01-06', 'present', now(), gen_random_uuid()) $$,
  'a new day can be saved');
select ok(
  (select checked_at is null and checked_by is null from public.attendance_days
    where work_date = '2031-01-06' and employee_id = '00000000-0000-4000-d000-000000000008' and archived_at is null),
  'a new day is never saved as checked');

update public.attendance_days set checked_at = '2000-01-01', checked_by = gen_random_uuid()
  where id = '00000000-0000-4000-e000-000000000102';
select ok(
  (select checked_by = auth.uid() and checked_at > '2001-01-01'
     from public.attendance_days where id = '00000000-0000-4000-e000-000000000102'),
  'checking records the admin and the time, not what the page sent');

update public.attendance_days set note = 'Worked the Sunday' where id = '00000000-0000-4000-e000-000000000102';
select ok(
  (select checked_at is not null from public.attendance_days where id = '00000000-0000-4000-e000-000000000102'),
  'a note change keeps the mark');

update public.attendance_days set morning_in = '08:00' where id = '00000000-0000-4000-e000-000000000102';
select ok(
  (select checked_at is null and checked_by is null from public.attendance_days where id = '00000000-0000-4000-e000-000000000102'),
  'changing the times clears the mark');

update public.attendance_days set checked_at = now() where id = '00000000-0000-4000-e000-000000000102';
-- With session times the status follows them (attendance-sessions), so change it to one without times.
update public.attendance_days set status = 'absent' where id = '00000000-0000-4000-e000-000000000102';
select ok(
  (select checked_at is null from public.attendance_days where id = '00000000-0000-4000-e000-000000000102'),
  'changing the attendance clears the mark');

update public.attendance_days set status = 'present' where id = '00000000-0000-4000-e000-000000000102';
update public.attendance_days set checked_at = now() where id = '00000000-0000-4000-e000-000000000102';
update public.attendance_days set checked_at = null where id = '00000000-0000-4000-e000-000000000102';
select ok(
  (select checked_at is null and checked_by is null from public.attendance_days where id = '00000000-0000-4000-e000-000000000102'),
  'a mark can be undone');
reset role;

-- Past Open, attendance is fixed, the mark included.
select set_config('request.jwt.claims', '', true);
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000101';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.attendance_days set checked_at = now() where id = '00000000-0000-4000-e000-000000000102' $$,
  '42501', null, 'no marking once the cutoff is past Open');
reset role;

select * from finish();
rollback;
