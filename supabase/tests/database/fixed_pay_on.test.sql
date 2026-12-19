-- Fixed pay (PAY-28, fixed-pay ticket 03): Attendance View learns who is on
-- fixed pay on a date through fixed_pay_on, and nothing more. The pay basis
-- table stays Payroll View only.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(8);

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

-- Juan is on fixed pay from 2 March 2015, Ana on daily pay. Mon 2 to Sat 7
-- March 2015 has passed, so each working day with nothing entered is an empty day.
update public.payroll_settings set rest_days = '{0}', work_start = '08:00';
insert into public.employees (id, first_name, last_name, hire_date, employment_type, department_id, job_designation_id) values
  ('00000000-0000-4000-d000-000000000621', 'Juan', 'Dela Cruz', '2015-01-02', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012'),
  ('00000000-0000-4000-d000-000000000622', 'Ana', 'Lopez', '2015-01-02', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000012');
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000621', '2015-03-02', '2015-03-07', '2015-03-07');
insert into public.employee_pay_basis (employee_id, basis, start_date) values
  ('00000000-0000-4000-d000-000000000621', 'fixed', '2015-03-02');

-- An attendance clerk: Attendance View only, no Payroll.
insert into public.roles (id, name) values ('00000000-0000-4000-e000-000000000621', 'Attendance test viewer');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-e000-000000000621', 'attendance', 'view');
update public.admin_accounts set archived_at = null, role_id = '00000000-0000-4000-e000-000000000621' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.employee_pay_basis where employee_id = '00000000-0000-4000-d000-000000000621'), 0::bigint,
  'Attendance View alone reads no switches');
select results_eq(
  $$ select f.employee_id from public.fixed_pay_on('2015-03-02') f where f.employee_id in ('00000000-0000-4000-d000-000000000621', '00000000-0000-4000-d000-000000000622') $$,
  $$ values ('00000000-0000-4000-d000-000000000621'::uuid) $$,
  'Attendance View learns who is on fixed pay on a date');
select is((select count(*) from public.fixed_pay_on('2015-03-01') f where f.employee_id = '00000000-0000-4000-d000-000000000621'), 0::bigint,
  'before the switch they are on daily pay');
select is((select waiting from public.waiting_requests('00000000-0000-4000-f000-000000000621') where employee_id = '00000000-0000-4000-d000-000000000621'), null::integer,
  'Attendance View is never asked for a fixed-pay employee''s days');
select is((select waiting from public.waiting_requests('00000000-0000-4000-f000-000000000621') where employee_id = '00000000-0000-4000-d000-000000000622'), 6,
  'and still for a daily-pay employee''s empty days');
reset role;

-- Before the authenticator code, or with no Attendance or Payroll View: nothing.
select pg_temp.act_as('admin-test@example.test', 'aal1');
select is((select count(*) from public.fixed_pay_on('2015-03-02')), 0::bigint, 'nothing before the authenticator code');
reset role;
select pg_temp.act_as('no-access-test@example.test', 'aal2');
select is((select count(*) from public.fixed_pay_on('2015-03-02')), 0::bigint, 'nothing without Attendance or Payroll View');
reset role;
set local role anon;
select throws_ok($$ select * from public.fixed_pay_on('2015-03-02') $$, '42501', null, 'signed-out visitors cannot call it');
reset role;

select * from finish();
rollback;
