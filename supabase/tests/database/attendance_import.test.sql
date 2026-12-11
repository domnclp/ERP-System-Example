-- The CSV import updates only live rows that still come from an import.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(15);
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
-- Jan 16–30 is marked as February's first cutoff: a second cutoff would
-- wait for Jan 1–15's approval.
insert into public.cutoffs (id, period_start, period_end, pay_day, pay_month, half) values
  ('00000000-0000-4000-e000-000000000101', '2032-01-01', '2032-01-15', '2032-01-15', '2032-01-01', 'first'),
  ('00000000-0000-4000-e000-000000000102', '2032-01-16', '2032-01-30', '2032-01-30', '2032-02-01', 'first');
insert into public.attendance_days (id, employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source) values
  ('00000000-0000-4000-a100-000000000001', '00000000-0000-4000-d000-000000000008', '2032-01-05', 'present', '08:00', '12:00', '13:00', '17:00', 'import'),
  ('00000000-0000-4000-a100-000000000002', '00000000-0000-4000-d000-000000000008', '2032-01-20', 'present', '08:00', '12:00', '13:00', '17:00', 'import');
insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source, archived_at) values
  ('00000000-0000-4000-d000-000000000009', '2032-01-05', 'present', '08:00', '12:00', '13:00', '17:00', 'import', now());

insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source) values
  ('00000000-0000-4000-d000-000000000008', '2032-01-06', 'present', '09:00', '12:00', '13:00', '17:00', 'manual');

-- The Admin role: Payroll and Attendance View, Create, Edit.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select results_eq(
  $$ select * from public.import_attendance_days('00000000-0000-4000-e000-000000000101', '[
     {"line":2,"employee_id":"00000000-0000-4000-d000-000000000008","work_date":"2032-01-05","morning_in":"08:30","morning_out":"12:00","afternoon_in":"13:00","afternoon_out":"17:00"},
     {"line":3,"employee_id":"00000000-0000-4000-d000-000000000009","work_date":"2032-01-05","morning_in":"08:00","morning_out":"12:00"},
     {"line":4,"employee_id":"00000000-0000-4000-d000-000000000008","work_date":"2032-01-06","morning_in":"08:00","morning_out":"12:00","afternoon_in":"13:00","afternoon_out":"17:00"}
     ]') $$,
  $$ values (1, 1, array[4], '{}'::integer[]) $$, 'the import counts new, updated and skipped rows');
select is(
  (select morning_in::text from public.attendance_days
    where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2032-01-06'),
  '09:00:00', 'a manual correction already present at write time is kept');
select is(
  (select morning_in::text from public.attendance_days where id = '00000000-0000-4000-a100-000000000001'),
  '08:30:00', 'the earlier imported day is updated in place');
select is(
  (select status::text from public.attendance_days
    where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2032-01-05' and archived_at is null),
  'half_day', 'a row with the afternoon empty comes in as a half day');
reset role;
select is(
  (select count(*)::int from public.attendance_days
    where employee_id = '00000000-0000-4000-d000-000000000009' and work_date = '2032-01-05' and archived_at is not null),
  1, 'the archived day stays archived; the new day is a new row');

-- An afternoon time out earlier than its time in is the next day, up to 07:00 (ATT-6).
select pg_temp.act_as('admin-test@example.test', 'aal2');
select results_eq(
  $$ select * from public.import_attendance_days('00000000-0000-4000-e000-000000000101', '[
     {"line":2,"employee_id":"00000000-0000-4000-d000-000000000008","work_date":"2032-01-07","morning_in":"08:00","morning_out":"12:00","afternoon_in":"13:00","afternoon_out":"01:00"}
     ]') $$,
  $$ values (1, 0, '{}'::integer[], '{}'::integer[]) $$, 'a 01:00 time out after 13:00 is imported');
select is(
  (select ends_next_day from public.attendance_days
    where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2032-01-07' and archived_at is null),
  true, 'the 01:00 time out is saved as the next day');
select throws_ok(
  $$ select public.import_attendance_days('00000000-0000-4000-e000-000000000101', '[
     {"line":2,"employee_id":"00000000-0000-4000-d000-000000000008","work_date":"2032-01-08","morning_in":"08:00","morning_out":"12:00","afternoon_in":"13:00","afternoon_out":"07:30"}
     ]') $$,
  '23514', null, 'a next-day time out after 07:00 is refused');

-- For field staff, morning_in is the time in and afternoon_out the time out (D19). Ricardo is a Driver.
select results_eq(
  $$ select * from public.import_attendance_days('00000000-0000-4000-e000-000000000101', '[
     {"line":2,"employee_id":"00000000-0000-4000-d000-000000000014","work_date":"2032-01-07","morning_in":"14:00","afternoon_out":"22:00"},
     {"line":3,"employee_id":"00000000-0000-4000-d000-000000000014","work_date":"2032-01-08","morning_in":"20:00","afternoon_out":"03:00"}
     ]') $$,
  $$ values (2, 0, '{}'::integer[], '{}'::integer[]) $$, 'a driver''s rows are imported');
select results_eq(
  $$ select work_date::text, morning_in::text, afternoon_out::text, ends_next_day, field_day from public.attendance_days
     where employee_id = '00000000-0000-4000-d000-000000000014' and work_date in ('2032-01-07', '2032-01-08') and archived_at is null
     order by work_date $$,
  $$ values ('2032-01-07', '14:00:00', '22:00:00', false, true), ('2032-01-08', '20:00:00', '03:00:00', true, true) $$,
  'a driver''s 14:00–22:00 row is a field day, and 20:00–03:00 ends the next day');
select throws_ok(
  $$ select public.import_attendance_days('00000000-0000-4000-e000-000000000101', '[
     {"line":2,"employee_id":"00000000-0000-4000-d000-000000000014","work_date":"2032-01-09","morning_in":"08:00","morning_out":"12:00","afternoon_in":"13:00","afternoon_out":"17:00"}
     ]') $$,
  '23514', null, 'a driver''s row with the middle times filled is refused');
reset role;

-- Past Open, the same write is refused, new days and updates alike.
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-e000-000000000102';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ select public.import_attendance_days('00000000-0000-4000-e000-000000000102',
     '[{"line":2,"employee_id":"00000000-0000-4000-d000-000000000008","work_date":"2032-01-20"}]') $$,
  '23514', 'Choose an open cutoff to import attendance.', 'an imported day in a cutoff past Open cannot be updated');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source)
     values ('00000000-0000-4000-d000-000000000009', '2032-01-21', 'present', 'import')
     on conflict (id) do update set status = excluded.status $$,
  '42501', null, 'no new imported day in a cutoff past Open');
reset role;

-- The same permissions as before: no two-factor, or signed out, means no write.
select pg_temp.act_as('admin-test@example.test', 'aal1');
select throws_ok(
  $$ select public.import_attendance_days('00000000-0000-4000-e000-000000000101',
     '[{"line":2,"employee_id":"00000000-0000-4000-d000-000000000009","work_date":"2032-01-06"}]') $$,
  '23514', 'Choose an open cutoff to import attendance.', 'without two-factor the import cannot read the cutoff');
reset role;
set local role anon;
select throws_ok(
  $$ select public.import_attendance_days('00000000-0000-4000-e000-000000000101', '[]') $$,
  '42501', null, 'signed-out visitors cannot call the import function');
reset role;

select * from finish();
rollback;
