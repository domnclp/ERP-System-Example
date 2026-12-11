-- The separation reason and the last day of work (REC-5, final-pay ticket 02):
-- both only for Separated, never before the hire date, and no attendance after it.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(13);

-- Juan, active, hired 2032-06-01, with nothing entered yet.
create temp table juan as select '00000000-0000-4000-d000-000000000301'::uuid as id;
insert into public.employees (id, first_name, last_name, hire_date, employment_type, department_id, job_designation_id)
  values ((select id from juan), 'Juan', 'Dela Cruz', '2032-06-01', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012');

select throws_like(
  $$update public.employees set status = 'separated', separation_reason = 'resigned' where id = (select id from juan)$$,
  '%employees_separated_on_when_separated%', 'Separated needs a last day of work');
select throws_like(
  $$update public.employees set status = 'separated', separated_on = '2032-09-02' where id = (select id from juan)$$,
  '%employees_separation_reason_when_separated%', 'Separated needs a reason');
select throws_like(
  $$update public.employees set separated_on = '2032-09-02' where id = (select id from juan)$$,
  '%employees_separated_on_when_separated%', 'Active has no last day of work');
select throws_like(
  $$update public.employees set status = 'on_leave', separation_reason = 'resigned' where id = (select id from juan)$$,
  '%employees_separation_reason_when_separated%', 'On leave has no reason');
select throws_like(
  $$update public.employees set status = 'separated', separated_on = '2032-05-31', separation_reason = 'resigned' where id = (select id from juan)$$,
  '%employees_separated_on_after_hire%', 'the last day of work is never before the hire date');

-- Two days entered in an open cutoff.
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000301', '2033-01-01', '2033-01-15', '2033-01-15');
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source)
  select id, d, 'present', '07:30', '12:00', '13:00', '17:00', 'manual'
  from juan cross join unnest(array['2033-01-03', '2033-01-05']::date[]) d;

select throws_ok(
  $$update public.employees set status = 'separated', separated_on = '2033-01-04', separation_reason = 'resigned' where id = (select id from juan)$$,
  '23514', 'Juan''s last day of work is January 4. Remove the entries after it first.',
  'a last day of work before attendance already entered is refused');
select lives_ok(
  $$update public.employees set status = 'separated', separated_on = '2033-01-05', separation_reason = 'laid_off' where id = (select id from juan)$$,
  'Separated with a reason and the last day of work saves');
select throws_ok(
  $$insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source)
    select id, '2033-01-06', 'present', '07:30', '12:00', '13:00', '17:00', 'manual' from juan$$,
  '23514', 'Juan''s last day of work is January 5. Days after it can''t be entered.',
  'attendance after the last day of work is refused');

-- Fill in present days covers a separated employee up to the last day of work (decision 20).
select public.fill_present_days(array['2033-01-04', '2033-01-06']::date[]);
select ok(exists(select 1 from public.attendance_days where employee_id = (select id from juan) and work_date = '2033-01-04'),
  'Fill in present days fills a day before the last day of work');
select ok(not exists(select 1 from public.attendance_days where employee_id = (select id from juan) and work_date = '2033-01-06'),
  'Fill in present days skips a day after it');

select throws_like(
  $$update public.employees set status = 'active' where id = (select id from juan)$$,
  '%employees_separated_on_when_separated%', 'Active can''t keep the last day of work');
select lives_ok(
  $$update public.employees set status = 'active', separated_on = null, separation_reason = null where id = (select id from juan)$$,
  'back to Active clears both');
select is(
  (select row(separated_on, separation_reason)::text from public.employees where id = (select id from juan)),
  '(,)', 'an active employee has no last day of work and no reason');

select * from finish();
rollback;
