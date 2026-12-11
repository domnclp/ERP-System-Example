-- Final pay locks the last day of work (PAY-26, final-pay ticket 04): once a
-- saved payslip is marked final pay, the date can't change; back to Active can.
-- A new date needs a rehire: attendance after the saved one (decision 22).
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(8);

-- Juan, separated on 2044-09-02, his final pay saved on Sep 1–15.
insert into public.employees (id, first_name, last_name, hire_date, employment_type, status, separated_on, separation_reason, department_id, job_designation_id)
  values ('00000000-0000-4000-d000-000000000501', 'Juan', 'Dela Cruz', '2044-01-02', 'regular', 'separated', '2044-09-02', 'resigned', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012'),
    ('00000000-0000-4000-d000-000000000502', 'Rosa', 'Reyes', '2044-01-02', 'regular', 'separated', '2044-09-02', 'resigned', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012');
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000511', '2044-09-01', '2044-09-15', '2044-09-15');
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000511';

-- Before any final payslip is saved, the date can change.
select lives_ok(
  $$update public.employees set separated_on = '2044-09-01' where id = '00000000-0000-4000-d000-000000000501'$$,
  'the last day of work changes before final pay is saved');
update public.employees set separated_on = '2044-09-02' where id = '00000000-0000-4000-d000-000000000501';

insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  select '00000000-0000-4000-f000-000000000511', id,
    '{"v":14,"contributionHalf":"month_end","finalPay":{"reason":"resigned","separatedOn":"2044-09-02"}}', 2400, 2400
  from unnest(array['00000000-0000-4000-d000-000000000501', '00000000-0000-4000-d000-000000000502']::uuid[]) id;
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000511';

select throws_ok(
  $$update public.employees set separated_on = '2044-09-01' where id = '00000000-0000-4000-d000-000000000501'$$,
  '23514', 'Juan''s final pay is approved with September 2, 2044 as the last day of work. To change it, send that cutoff back first. A rehire needs attendance after that day.',
  'changing the last day of work after final pay is saved is refused');
select lives_ok(
  $$update public.employees set status = 'active', separated_on = null, separation_reason = null where id = '00000000-0000-4000-d000-000000000501'$$,
  'back to Active is allowed after final pay');
select is(
  (select count(*)::integer from public.payslips where employee_id = '00000000-0000-4000-d000-000000000501' and archived_at is null),
  1, 'the saved final payslip stays');

-- Rosa goes back to Active. A new last day of work with no attendance after
-- September 2 is a date fix, refused; after a day of work it's a rehire.
update public.employees set status = 'active', separated_on = null, separation_reason = null where id = '00000000-0000-4000-d000-000000000502';
select throws_ok(
  $$update public.employees set status = 'separated', separated_on = '2044-09-20', separation_reason = 'resigned' where id = '00000000-0000-4000-d000-000000000502'$$,
  '23514', 'Rosa''s final pay is approved with September 2, 2044 as the last day of work. To change it, send that cutoff back first. A rehire needs attendance after that day.',
  'a new last day of work through Active, with no attendance after the saved one, is refused');
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source)
  values ('00000000-0000-4000-d000-000000000502', '2044-09-17', 'present', '07:30', '12:00', '13:00', '17:00', 'manual');
select lives_ok(
  $$update public.employees set status = 'separated', separated_on = '2044-09-20', separation_reason = 'resigned' where id = '00000000-0000-4000-d000-000000000502'$$,
  'a rehire who worked after the saved last day of work can leave again');
select lives_ok(
  $$update public.employees set status = 'separated', separated_on = '2044-09-02', separation_reason = 'resigned' where id = '00000000-0000-4000-d000-000000000501'$$,
  'the same separation again, with the saved date, is allowed');

-- Final pay on the first cutoff worked out the whole month, so archiving
-- doesn't wait for Sep 16–30 (decision 21).
select lives_ok(
  $$update public.employees set archived_at = now() where id = '00000000-0000-4000-d000-000000000501'$$,
  'archiving doesn''t wait for the month''s second cutoff after whole-month final pay');

select * from finish();
rollback;
