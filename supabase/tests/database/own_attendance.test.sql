-- Nobody enters or decides their own attendance (ACC-3, D21, S3).
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(23);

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

-- Fixtures, written as trusted code. The Super Admin is linked to employee 08;
-- employee 09 is someone else. Each gets a plain day, an absence, a late day
-- and an overtime day.
-- admin-test is the Logistics Head, an attendance clerk.
update public.admin_accounts set archived_at = null, role_id = '00000000-0000-4000-a000-000000000003'
  where email = 'admin-test@example.test';
update public.admin_accounts set employee_id = '00000000-0000-4000-d000-000000000008'
  where email = 'super-admin-test@example.test';
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000601', '2034-01-01', '2034-01-15', '2034-01-16');
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out)
select e.id, v.work_date, v.status::public.attendance_status, v.morning_in::time, '12:00', '13:00', v.afternoon_out::time
from (values ('00000000-0000-4000-d000-000000000008'::uuid), ('00000000-0000-4000-d000-000000000009')) e(id)
cross join (values ('2034-01-02'::date, 'present', '07:30', '17:00'),
                   ('2034-01-04', 'present', '09:00', '17:00'),
                   ('2034-01-05', 'present', '07:30', '19:00')) v(work_date, status, morning_in, afternoon_out);
insert into public.attendance_days (employee_id, work_date, status) values
  ('00000000-0000-4000-d000-000000000008', '2034-01-03', 'absent'),
  ('00000000-0000-4000-d000-000000000009', '2034-01-03', 'absent');
-- Employee 09 is also the Logistics Assistant, another attendance clerk.
insert into auth.users (id, email, aud, role) values
  ('d0000000-0000-4000-a000-000000000701', 'assistant@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id, employee_id) values
  ('d0000000-0000-4000-a000-000000000701', 'assistant@example.test', 'Assistant', '00000000-0000-4000-a000-000000000004',
   '00000000-0000-4000-d000-000000000009');
create temp table days as select employee_id, work_date, id, updated_at from public.attendance_days
  where work_date between '2034-01-01' and '2034-01-15';
grant select on days to authenticated;

select pg_temp.act_as('super-admin-test@example.test', 'aal2');

-- Their own days: the Super Admin is no exception.
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000008', '2034-01-06', 'absent') $$,
  '42501', 'You can''t enter or decide your own attendance. Ask another admin with Attendance access.',
  'an admin cannot type a day on their own record');
select throws_ok(
  $$ update public.attendance_days set afternoon_out = '16:30' where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2034-01-02' $$,
  '42501', 'You can''t enter or decide your own attendance. Ask another admin with Attendance access.',
  'an admin cannot change their own day');
select throws_ok(
  $$ update public.attendance_days set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2034-01-02' $$,
  '42501', 'You can''t enter or decide your own attendance. Ask another admin with Attendance access.',
  'an admin cannot archive their own day');
select throws_ok(
  $$ select public.decide_day_request(id, '00000000-0000-4000-e000-000000000601', updated_at, 'approved')
     from days where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2034-01-03' $$,
  '42501', 'You can''t enter or decide your own attendance. Ask another admin with Attendance access.',
  'an admin cannot decide their own day request');
select throws_ok(
  $$ select public.decide_time_request(id, '00000000-0000-4000-e000-000000000601', updated_at, 'late', 'with_deduction')
     from days where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2034-01-04' $$,
  '42501', 'You can''t enter or decide your own attendance. Ask another admin with Attendance access.',
  'an admin cannot decide their own late request');
select throws_ok(
  $$ select public.decide_day_overtime(id, '00000000-0000-4000-e000-000000000601', updated_at, 'rejected')
     from days where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2034-01-05' $$,
  '42501', 'You can''t enter or decide your own attendance. Ask another admin with Attendance access.',
  'an admin cannot decide their own overtime');

-- Someone else's days.
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000009', '2034-01-06', 'absent') $$,
  'an admin types a day for someone else');
select lives_ok(
  $$ update public.attendance_days set afternoon_out = '16:30' where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2034-01-02' $$,
  'an admin changes someone else''s day');
select lives_ok(
  $$ select public.decide_day_request(id, '00000000-0000-4000-e000-000000000601', updated_at, 'approved')
     from days where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2034-01-03' $$,
  'an admin decides someone else''s day request');
select lives_ok(
  $$ select public.decide_time_request(id, '00000000-0000-4000-e000-000000000601', updated_at, 'late', 'with_deduction')
     from days where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2034-01-04' $$,
  'an admin decides someone else''s late request');
select lives_ok(
  $$ select public.decide_day_overtime(id, '00000000-0000-4000-e000-000000000601', updated_at, 'rejected')
     from days where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2034-01-05' $$,
  'an admin decides someone else''s overtime');
select lives_ok(
  $$ update public.attendance_days set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2034-01-06' $$,
  'an admin archives someone else''s day');

-- Fill in present days skips their own day and counts it (S3).
select is((select skipped from public.fill_present_days(array['2034-01-09']::date[])), 1,
  'Fill in present days skips the admin''s own day and counts it');
select is((select count(*) from public.attendance_days where work_date = '2034-01-09'
    and employee_id = '00000000-0000-4000-d000-000000000008'), 0::bigint, 'and writes no day for them');

-- The import reports their own rows and imports the rest (S3).
select results_eq(
  $$ select added, own from public.import_attendance_days('00000000-0000-4000-e000-000000000601', '[
       {"line": 2, "employee_id": "00000000-0000-4000-d000-000000000008", "work_date": "2034-01-10", "morning_in": "07:30", "morning_out": "12:00", "afternoon_in": "13:00", "afternoon_out": "17:00"},
       {"line": 3, "employee_id": "00000000-0000-4000-d000-000000000009", "work_date": "2034-01-10", "morning_in": "07:30", "morning_out": "12:00", "afternoon_in": "13:00", "afternoon_out": "17:00"}
     ]') $$,
  $$ values (1, array[2]) $$,
  'the import reports the admin''s own row and imports the other');
reset role;

-- The Logistics Head decides the Super Admin's days.
select set_config('request.jwt.claims', '', true);
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ select public.decide_day_request(id, '00000000-0000-4000-e000-000000000601', updated_at, 'approved')
     from days where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2034-01-03' $$,
  'the Logistics Head decides the Super Admin''s day request');
-- Only the Super Admin decides another admin's days (ACC-3).
select is(public.is_admin_employee('00000000-0000-4000-d000-000000000009'), true, 'the Logistics Assistant''s record is an admin''s');
select is(public.is_admin_employee('00000000-0000-4000-d000-000000000008'), false, 'the Super Admin''s record is left out');
select throws_ok(
  $$ select public.decide_day_overtime(id, '00000000-0000-4000-e000-000000000601', updated_at, 'undo')
     from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2034-01-05' $$,
  '42501', 'Only the Super Admin decides the attendance of an employee who is also an admin.',
  'the Logistics Head cannot decide the Logistics Assistant''s days');
select lives_ok(
  $$ update public.attendance_days set note = 'Checked' where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2034-01-02' $$,
  'but still types them');
reset role;

-- Only the Super Admin links an account to an employee, even with Users Edit (ACC-3).
select set_config('request.jwt.claims', '', true);
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-000000000003', 'users', 'view'), ('00000000-0000-4000-a000-000000000003', 'users', 'edit');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.admin_accounts set employee_id = null where email = 'assistant@example.test' $$,
  '42501', 'Only the Super Admin can change an account''s employee record.',
  'Users Edit cannot unlink an account from its employee');
reset role;
select set_config('request.jwt.claims', '', true);
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok(
  $$ update public.admin_accounts set employee_id = null where email = 'assistant@example.test' $$,
  'the Super Admin unlinks an account');
reset role;

-- Trusted code isn't blocked.
select set_config('request.jwt.claims', '', true);
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000008', '2034-01-11', 'absent') $$,
  'trusted code writes a linked employee''s day');

select * from finish();
rollback;
