-- Fixed pay (PAY-28, fixed-pay ticket 02): an employee on fixed pay on a
-- cutoff's first day has no attendance requests or empty days waiting, so
-- they never hold review up. Their cash advances still wait.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(4);

-- Juan is on fixed pay, Ana on daily pay. Mon 2 to Sat 7 March 2015 has passed,
-- so each working day with nothing entered is an empty day.
update public.payroll_settings set rest_days = '{0}', work_start = '08:00';
insert into public.employees (id, first_name, last_name, hire_date, employment_type, department_id, job_designation_id) values
  ('00000000-0000-4000-d000-000000000611', 'Juan', 'Dela Cruz', '2015-01-02', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012'),
  ('00000000-0000-4000-d000-000000000612', 'Ana', 'Lopez', '2015-01-02', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012');
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000611', '2015-03-02', '2015-03-07', '2015-03-07');
insert into public.employee_pay_basis (employee_id, basis, start_date) values
  ('00000000-0000-4000-d000-000000000611', 'fixed', '2015-03-02');
-- Juan came in late on Monday: a late request, if he were on daily pay.
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out) values
  ('00000000-0000-4000-d000-000000000611', '2015-03-02', 'present', '09:00', '12:00', '13:00', '17:00');

select is((select waiting from public.waiting_requests('00000000-0000-4000-f000-000000000611') where employee_id = '00000000-0000-4000-d000-000000000611'), null::integer,
  'fixed pay has no attendance requests or empty days waiting');
select is((select waiting from public.waiting_requests('00000000-0000-4000-f000-000000000611') where employee_id = '00000000-0000-4000-d000-000000000612'), 6,
  'daily pay still waits on each empty day');

-- A cash advance still waits for a decision on fixed pay.
insert into public.cash_advances (employee_id, cutoff_id, days) values
  ('00000000-0000-4000-d000-000000000611', '00000000-0000-4000-f000-000000000611', 1);
select is((select waiting from public.waiting_requests('00000000-0000-4000-f000-000000000611') where employee_id = '00000000-0000-4000-d000-000000000611'), 1,
  'a fixed-pay employee''s cash advance still waits');

-- Switched back to daily pay before the cutoff: the late day and the empty days wait again.
update public.employee_pay_basis set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000611';
select is((select waiting from public.waiting_requests('00000000-0000-4000-f000-000000000611') where employee_id = '00000000-0000-4000-d000-000000000611'), 7,
  'on daily pay the late day, five empty days and the cash advance wait');

select * from finish();
rollback;
