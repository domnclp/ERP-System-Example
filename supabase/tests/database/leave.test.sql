-- Leave allowances and the leave benefit (payroll phase 6, leave-benefit
-- tickets 01 and 02): access, the allowance rule and the balance checks.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(18);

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
-- A November 2031 hire and a contractual one, and an open cutoff for their leave.
insert into public.employees (id, employee_no, first_name, last_name, department_id, job_designation_id, hire_date, status, employment_type) values
  ('00000000-0000-4000-d000-000000000901', 'EMP-9901', 'Nora', 'Novembre', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2031-11-03', 'active', 'regular'),
  ('00000000-0000-4000-d000-000000000902', 'EMP-9902', 'Carlo', 'Contrata', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2030-01-06', 'active', 'contractual');
insert into public.cutoffs (period_start, period_end, pay_day, pay_month, half) values ('2031-11-16', '2031-11-28', '2031-11-28', '2031-11-01', 'month_end');
insert into public.holidays (holiday_date, name, kind) values ('2031-11-19', 'Test Special Day', 'special_non_working');

set local role anon;
select throws_ok($$ select count(*) from public.leave_entitlements $$, '42501', null, 'signed-out visitors cannot read leave');
reset role;

select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.leave_entitlements (employee_id, year, kind, days, note) values ('00000000-0000-4000-d000-000000000008', 2031, 'annual', 7, '2 carried over') $$,
  'Admin can set an allowance');
select throws_ok(
  $$ insert into public.leave_entitlements (employee_id, year, kind, days) values ('00000000-0000-4000-d000-000000000008', 2031, 'annual', 5) $$,
  '23505', null, 'one allowance per employee, year and kind');
select throws_ok(
  $$ update public.leave_entitlements set days = 9 where year = 2031 $$,
  '42501', null, 'an allowance is replaced, not edited');
select throws_ok($$ delete from public.leave_entitlements $$, '42501', null, 'nobody can hard-delete an allowance');

-- The allowance rule
select is((select leave_by_hire_month from public.payroll_settings), '{5,5,4,4,3,3,3,2,2,1,1,1}'::smallint[], 'the hire-month table starts at 5 for January down to 1 for December');
select results_eq(
  $$ select kind::text, allowed, source from public.leave_balances('00000000-0000-4000-d000-000000000901', 2031) order by kind $$,
  $$ values ('annual', 1::numeric, 'hire_month'), ('sick', 1::numeric, 'hire_month') $$,
  'a November hire gets 1 day of each');
select results_eq(
  $$ select kind::text, allowed, source from public.leave_balances('00000000-0000-4000-d000-000000000009', 2031) order by kind $$,
  $$ values ('annual', 5::numeric, 'yearly'), ('sick', 5::numeric, 'yearly') $$,
  'someone hired in an earlier year gets the full days');
select results_eq(
  $$ select allowed, source from public.leave_balances('00000000-0000-4000-d000-000000000902', 2031) $$,
  $$ values (5::numeric, 'yearly'), (5::numeric, 'yearly') $$,
  'a contractual employee gets leave like a regular');
select results_eq(
  $$ select allowed, source from public.leave_balances('00000000-0000-4000-d000-000000000008', 2031) where kind = 'annual' $$,
  $$ values (7::numeric, 'set') $$,
  'a set allowance wins');

-- Using leave
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000901', '2031-11-17', 'sick_leave') $$,
  'a regular uses their 1 day of sick leave');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000901', '2031-11-18', 'sick_leave') $$,
  '23514', 'No sick leave is left for 2031.', 'sick leave past the balance is refused');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000901', '2031-11-18', 'leave') $$,
  'service incentive leave is its own balance');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000901', '2031-11-20', 'leave') $$,
  '23514', 'No service incentive leave is left for 2031.', 'the refusal names service incentive leave (PAY-9)');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000902', '2031-11-17', 'leave') $$,
  'a contractual employee uses service incentive leave');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000009', '2031-11-16', 'leave') $$,
  '23514', 'Nov 16 is a rest day, not a working day. Leave is only for working days.', 'no leave on a rest day');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000009', '2031-11-19', 'sick_leave') $$,
  '23514', 'Nov 19 is Test Special Day, not a working day. Leave is only for working days.', 'no leave on a special non-working day');
select throws_ok(
  $$ insert into public.leave_entitlements (employee_id, year, kind, days) values ('00000000-0000-4000-d000-000000000901', 2031, 'sick', 0) $$,
  '23514', null, 'an allowance can''t go below the days already used');
reset role;

select * from finish();
rollback;
