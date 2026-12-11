-- Fill in present days as one write (speed ticket 03): fill_present_days adds
-- a present day for each active employee on each given day without a live
-- entry, and keeps every rule a plain insert has.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(6);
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
  ('00000000-0000-4000-e000-000000000201', '2033-01-01', '2033-01-15', '2033-01-15');
-- One day already entered, at other hours, for an active office employee: Fill
-- must leave it alone.
create temp table entered as
  select e.id from public.employees e join public.job_designations j on j.id = e.job_designation_id
  where e.archived_at is null and e.status = 'active' and not j.field_staff order by e.employee_no limit 1;
grant select on entered to authenticated;
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source)
  select id, '2033-01-03', 'present', '07:45', '12:00', '13:00', '17:00', 'manual' from entered;

-- What Fill should add: every active employee on both days, less the one entered.
create temp table expected as
  select count(*)::int * 2 - 1 as n from public.employees
  where archived_at is null and status = 'active' and (hire_date is null or hire_date <= '2033-01-03');
grant select on expected to authenticated;

-- The Admin role: Payroll and Attendance View, Create, Edit.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is(
  (select added from public.fill_present_days(array['2033-01-03', '2033-01-04']::date[])),
  (select n from expected),
  'Admin fills every active employee on each day without an entry');
select is(
  (select added from public.fill_present_days(array['2033-01-03', '2033-01-04']::date[])),
  0, 'filling again adds nothing');
reset role;

select is(
  (select morning_in::text from public.attendance_days
    where employee_id = (select id from entered) and work_date = '2033-01-03' and archived_at is null),
  '07:45:00', 'a day already entered keeps its own hours');
select ok(
  (select (morning_in, morning_out, afternoon_in, afternoon_out) = ('08:00'::time, '12:00'::time, '13:00'::time, '17:00'::time)
     from public.attendance_days a join entered p on p.id = a.employee_id
    where a.work_date = '2033-01-04' and a.archived_at is null limit 1),
  'a filled day gets both sessions at the scheduled hours');
select is(
  (select count(*)::int from public.attendance_days a join public.employees e on e.id = a.employee_id
    where a.work_date in ('2033-01-03', '2033-01-04') and a.archived_at is null and e.status <> 'active'),
  0, 'people on leave or separated are not filled');

-- Past Open, the open-cutoff rule refuses it.
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000201';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ select public.fill_present_days(array['2033-01-05']::date[]) $$,
  '42501', 'The cutoff for Jan 5, 2033 is past Open, so its attendance is fixed.',
  'Fill is refused once the cutoff is past Open');
reset role;

select * from finish();
rollback;
