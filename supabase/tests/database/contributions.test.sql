-- Contribution tables and payroll rules: access and rules.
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

update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';

set local role anon;
select throws_ok($$ select count(*) from public.contribution_tables $$, '42501', null, 'signed-out visitors cannot read contribution tables');
reset role;

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is(
  (select array_agg(agency::text order by agency) from public.contribution_tables where archived_at is null),
  '{sss,philhealth,pagibig}', 'the three official tables are there');
select is(
  (select jsonb_array_length(rows) from public.contribution_tables where agency = 'sss'),
  61, 'SSS has 61 brackets, ₱5,000 to ₱35,000 in ₱500 steps');
select is(
  (select rows -> 40 from public.contribution_tables where agency = 'sss'),
  '{"from": 24750, "to": 25249.99, "employee": {"kind": "fixed", "value": 1250.00}, "employer": {"kind": "fixed", "value": 2500.00}, "ec": 30}'::jsonb,
  'the ₱25,000 SSS bracket: ₱1,250 employee, ₱2,500 employer, ₱30 EC');
select lives_ok(
  $$ insert into public.contribution_tables (agency, effective_date, rows)
     values ('pagibig', '2030-01-01', '[{"from": 0, "to": null, "employee": {"kind": "fixed", "value": 200}, "employer": {"kind": "fixed", "value": 200}, "ec": 0}]') $$,
  'Admin can add a table version');
select throws_ok(
  $$ insert into public.contribution_tables (agency, effective_date, rows) values ('pagibig', '2030-01-01', '[{"from": 0}]') $$,
  '23505', null, 'one version per agency per start date');
select throws_ok(
  $$ insert into public.contribution_tables (agency, effective_date, rows) values ('sss', '2031-01-01', '[]') $$,
  '23514', null, 'a version has at least one row');
select lives_ok(
  $$ update public.payroll_settings set night_differential_percent = 10 $$,
  'Admin can change the payroll settings');
select throws_ok($$ delete from public.contribution_tables $$, '42501', null, 'nobody can hard-delete a contribution table');
reset role;

select * from finish();
rollback;
