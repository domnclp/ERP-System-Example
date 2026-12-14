-- Absences worked out from empty days (attendance-sessions ticket 04): a working
-- day before today with nothing entered waits for a decision and blocks review.
begin;
select plan(7);

create function pg_temp.act_as(p_email text, p_aal text) returns void
language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', (select id from auth.users where email = p_email), 'role', 'authenticated', 'aal', p_aal)::text,
    true
  );
  set local role authenticated;
end;
$$;

update public.payroll_settings set rest_days = '{0}';
update public.employees set status = 'active', hire_date = '2018-01-01' where id = '00000000-0000-4000-d000-000000000008';
-- Sunday Jan 6 to Wednesday Jan 9, 2019: long past.
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000401', '2019-01-06', '2019-01-09', '2019-01-09');
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out) values
  ('00000000-0000-4000-d000-000000000008', '2019-01-07', 'present', '07:30', '12:00', '13:00', '17:00');

create function pg_temp.waiting() returns integer
language sql as $$
  select coalesce((select waiting from public.waiting_requests('00000000-0000-4000-e000-000000000401')
                   where employee_id = '00000000-0000-4000-d000-000000000008'), 0)
$$;

select is(pg_temp.waiting(), 2, 'two empty working days wait; the Sunday and the day worked don''t');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000401' $$,
  '23514', null, 'empty days block review like any waiting request');
select is(
  (select count(*)::integer from public.waiting_requests('00000000-0000-4000-e000-000000000401') w
     join public.employees e on e.id = w.employee_id where e.hire_date > '2019-01-09'),
  0, 'nobody is absent before they were hired');

select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok(
  $$ select public.approve_empty_day('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000401', '2019-01-08') $$,
  'Attendance Approve can approve an empty day''s absence');
reset role;
select ok(
  (select status = 'absent' and day_decision = 'approved' and day_decided_by is not null from public.attendance_days
    where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2019-01-08' and archived_at is null),
  'approving saves the day as Absent, decided, with who decided');

insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out) values
  ('00000000-0000-4000-d000-000000000008', '2019-01-09', 'present', '07:30', '12:00', '13:00', '17:00');
select is(pg_temp.waiting(), 0, 'entering times replaces the absence');

select set_config('request.jwt.claims', '', true);
select is(
  (select count(*)::integer from public.waiting_requests('00000000-0000-4000-e000-000000000401') w
     join public.employees e on e.id = w.employee_id where e.status <> 'active' and (e.separated_on is null or e.separated_on < '2019-01-09')),
  0, 'nobody is expected after their last day of work (REC-5)');

select * from finish();
rollback;
