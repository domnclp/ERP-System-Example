-- The Attendance module (ACC-5): its grants, what it reads and what it can't.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(26);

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

-- Each starter role's Attendance grants match its Payroll grants, less Export (D5).
-- The Logistics Head and Logistics Assistant have the full module (D4).
select is(
  (select count(*) from (
    (select role_id, action from public.role_permissions
      where module = 'payroll' and action <> 'export' and role_id::text like '00000000-0000-4000-a000-%'
        and role_id not in ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004'))
    except
    (select role_id, action from public.role_permissions where module = 'attendance')) x),
  0::bigint, 'every starter role with a Payroll grant has the matching Attendance grant');
select is(
  (select count(*) from (
    (select role_id, action from public.role_permissions
      where module = 'attendance' and role_id::text like '00000000-0000-4000-a000-%'
        and role_id not in ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004'))
    except
    (select role_id, action from public.role_permissions where module = 'payroll')) x),
  0::bigint, 'no other starter role has an Attendance grant without the Payroll one');
select results_eq(
  $$ select r.name, array_agg(p.action::text order by p.action) from public.roles r
     join public.role_permissions p on p.role_id = r.id and p.module = 'attendance'
     where r.id in ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004')
     group by r.name order by r.name $$,
  $$ values ('Logistics Assistant', array['view', 'create', 'edit', 'delete', 'approve']),
            ('Logistics Head', array['view', 'create', 'edit', 'delete', 'approve']) $$,
  'the Logistics Head and Logistics Assistant have the full Attendance module');
select throws_ok(
  $$ insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000003', 'attendance', 'export') $$,
  '23514', null, 'Attendance has no Export');

-- Fixtures, written as trusted code.
update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000501', '2031-01-01', '2031-01-15', '2031-01-15');
insert into public.cash_advances (employee_id, cutoff_id, days) values
  ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000501', 1);
insert into public.terminal_punches (device_sn, terminal_id, work_date, punch_time) values ('TEST', '9999', '2031-01-02', '07:45');
create temp table t_counts as select
  (select count(*) from public.employees) as employees,
  (select count(*) from public.holidays) as holidays,
  (select count(*) from public.terminal_punches) as punches,
  (select id from public.cash_advances where cutoff_id = '00000000-0000-4000-e000-000000000501') as advance,
  (select work_start from public.payroll_settings) as work_start;
grant select on t_counts to authenticated;

-- An attendance clerk: Attendance View, Create and Edit only.
insert into public.roles (id, name) values
  ('00000000-0000-4000-e000-000000000511', 'Attendance test clerk'),
  ('00000000-0000-4000-e000-000000000512', 'Attendance test approver'),
  ('00000000-0000-4000-e000-000000000513', 'Payroll test viewer');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-e000-000000000511', 'attendance', 'view'),
  ('00000000-0000-4000-e000-000000000511', 'attendance', 'create'),
  ('00000000-0000-4000-e000-000000000511', 'attendance', 'edit'),
  ('00000000-0000-4000-e000-000000000512', 'attendance', 'view'),
  ('00000000-0000-4000-e000-000000000512', 'attendance', 'delete'),
  ('00000000-0000-4000-e000-000000000512', 'attendance', 'approve'),
  ('00000000-0000-4000-e000-000000000513', 'payroll', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000511' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out)
     values ('00000000-0000-4000-d000-000000000008', '2031-01-02', 'present', '07:30', '12:00', '13:00', '17:00') $$,
  'an Attendance-only clerk can type a day');
select lives_ok(
  $$ update public.attendance_days set afternoon_out = '16:30' where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2031-01-02' $$,
  'an Attendance-only clerk can change a day');
select is((select afternoon_out from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2031-01-02'),
  '16:30'::time, 'and reads it back');
-- The leave balance guard reads the Leave table as its owner.
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000008', '2031-01-06', 'leave') $$,
  'an Attendance-only clerk can type a leave day');
select is((select count(*) from public.leave_balances('00000000-0000-4000-d000-000000000008', 2031)), 2::bigint,
  'an Attendance-only clerk reads the leave days left');
select throws_ok(
  $$ update public.attendance_days set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2031-01-06' $$,
  '42501', 'You don''t have permission to archive this.', 'archiving a day needs Attendance Archive');
insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000008', '2031-01-03', 'absent');
select throws_ok(
  $$ select public.decide_day_request(id, '00000000-0000-4000-e000-000000000501', updated_at, 'approved')
     from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2031-01-03' $$,
  '42501', 'Deciding a request needs Attendance Approve.', 'deciding a day request needs Attendance Approve');

-- What the Attendance pages read (D22).
select ok((select count(*) from public.cutoffs where id = '00000000-0000-4000-e000-000000000501') = 1, 'the clerk reads cutoffs');
select is((select count(*) from public.employees), (select employees from t_counts), 'the clerk reads every employee');
select is((select count(*) from public.holidays), (select holidays from t_counts), 'the clerk reads the holidays');
select is((select count(*) from public.payroll_settings), 1::bigint, 'the clerk reads the work schedule');
select is((select count(*) from public.terminal_punches), (select punches from t_counts), 'the clerk reads terminal punches');
select ok((select count(*) from public.departments) > 0 and (select count(*) from public.job_designations) > 0,
  'the clerk reads departments and job designations');
-- Pay stays with Payroll (D3, S5).
select is((select count(*) from public.employee_rates) + (select count(*) from public.payslips) + (select count(*) from public.adjustments),
  0::bigint, 'the clerk reads no rates, payslips or adjustments');
select is((select count(*) from public.cash_advances), 0::bigint, 'the clerk reads no bale');
update public.payroll_settings set work_start = work_start + interval '1 minute';
select is((select work_start from public.payroll_settings), (select work_start from t_counts), 'the clerk cannot change the work schedule');
reset role;

-- An approver with Attendance View, Archive and Approve.
select set_config('request.jwt.claims', '', true);
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000512' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ select public.decide_day_request(id, '00000000-0000-4000-e000-000000000501', updated_at, 'approved')
     from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2031-01-03' $$,
  'Attendance Approve decides a day request');
select lives_ok(
  $$ update public.attendance_days set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000008' and work_date = '2031-01-06' $$,
  'Attendance Archive archives a day');
select throws_ok(
  $$ select public.decide_cash_advance(advance, '00000000-0000-4000-e000-000000000501', now(), 'approved') from t_counts $$,
  '42501', null, 'Attendance Approve does not decide bale');
reset role;

-- Payroll View alone still reads attendance and can't write it.
select set_config('request.jwt.claims', '', true);
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000513' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select ok((select count(*) from public.attendance_days where employee_id = '00000000-0000-4000-d000-000000000008' and work_date >= '2031-01-01') = 3,
  'Payroll View reads attendance days');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000008', '2031-01-07', 'absent') $$,
  '42501', null, 'Payroll View cannot type a day');
select is((select count(*) from public.terminal_punches), 0::bigint, 'Payroll View alone reads no terminal punches');

select * from finish();
rollback;
