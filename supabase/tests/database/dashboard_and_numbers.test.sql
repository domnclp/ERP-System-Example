-- Automatic employee numbers and the Dashboard's cutoff calendar (2026-10-31).
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(9);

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

-- Setup as trusted code: only a one-day test cutoff covers today in Manila,
-- paid on the next working day, with a holiday tomorrow outside it; and the
-- Admin test account moved to a role with no permissions at all.
create temp table t_day as select (now() at time zone 'Asia/Manila')::date as today;
update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
-- An open cutoff is removed only once its adjustments and cash advances are (db:year adds some).
update public.adjustments set archived_at = now() where cutoff_id in (select id from public.cutoffs where (select today from t_day) between period_start and period_end);
update public.cash_advances set archived_at = now() where cutoff_id in (select id from public.cutoffs where (select today from t_day) between period_start and period_end);
update public.cutoffs set archived_at = now() where (select today from t_day) between period_start and period_end;
insert into public.cutoffs (id, period_start, period_end, pay_day)
  select '00000000-0000-4000-f000-0000000000ff', today, today,
    (select d::date from generate_series(today, today + 10, interval '1 day') d
     where extract(dow from d) <> all (coalesce((select rest_days from public.payroll_settings), '{0}'))
       and not exists (select 1 from public.holidays h where h.holiday_date = d::date and h.archived_at is null and h.kind <> 'special_working')
     order by d limit 1)
  from t_day;
grant select on t_day to authenticated;
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000ff', 'Nothing yet');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000ff' where email = 'admin-test@example.test';
insert into public.employees (id, employee_no, first_name, last_name, employment_type, archived_at, department_id, job_designation_id)
  values ('00000000-0000-4000-d000-0000000000fe', 'AEP-' || to_char(now() at time zone 'Asia/Manila', 'YYYY') || '-500', 'Old', 'Archived', 'regular', now(), '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000013');

-- Numbers
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
insert into public.employees (id, first_name, last_name, employment_type, department_id, job_designation_id) values ('00000000-0000-4000-d000-0000000000ff', 'New', 'Person', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000013');
select is(
  (select employee_no from public.employees where id = '00000000-0000-4000-d000-0000000000ff'),
  'AEP-' || to_char(now() at time zone 'Asia/Manila', 'YYYY') || '-501',
  'a new employee gets the next number, archived numbers counted');
select throws_ok(
  $$ update public.employees set employee_no = 'EMP-9999' where id = '00000000-0000-4000-d000-0000000000ff' $$,
  '42501', 'An employee number never changes.',
  'nobody can change an employee number, the Super Admin included');
select lives_ok(
  $$ update public.employees set job_designation_id = '00000000-0000-4000-b100-000000000014' where id = '00000000-0000-4000-d000-0000000000ff' $$,
  'the rest of the employee still changes');

-- Calendar
reset role;
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*)::int from public.cutoffs), 0, 'an account without Payroll reads no cutoffs');
select is((select count(*)::int from public.holidays), 0, 'nor any holidays');
select results_eq(
  $$ select period_start, period_end from public.current_cutoff_calendar() $$,
  $$ select today, today from t_day $$,
  'but it gets the period of the cutoff that covers today');
select is(
  (select jsonb_typeof(holidays) from public.current_cutoff_calendar()),
  'array',
  'with the holidays inside it as a list');

reset role;
select pg_temp.act_as('admin-test@example.test', 'aal1');
select is_empty($$ select * from public.current_cutoff_calendar() $$, 'nothing before the authenticator code');

reset role;
select set_config('request.jwt.claims', '', true);
update public.cutoffs set archived_at = now() where id = '00000000-0000-4000-f000-0000000000ff';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is_empty($$ select * from public.current_cutoff_calendar() $$, 'nothing when no cutoff covers today');

select * from finish();
rollback;
