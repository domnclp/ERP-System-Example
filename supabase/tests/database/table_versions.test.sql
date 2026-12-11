-- Contribution and withholding table versions: approved payroll keeps the
-- version it used. Run with:  npx supabase test db
begin;
select plan(7);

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

-- An approved second cutoff, March 2040, which used the seeded tables.
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000301', '2040-03-16', '2040-03-31', '2040-03-31');
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000301';
insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  values ('00000000-0000-4000-f000-000000000301', '00000000-0000-4000-d000-000000000008', '{"v":3}', 100, 90);
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000301';

select pg_temp.act_as('admin-test@example.test', 'aal2');
-- Any approved cutoff may be named: db:year's 2026 cutoffs used the table too.
select throws_like(
  $$ update public.contribution_tables set rows = rows where agency = 'sss' and effective_date = '2025-01-01' $$,
  'The approved cutoff ending % used this table, so it can''t change. Add a new version instead.',
  'a contribution table an approved cutoff used is locked');
select throws_ok(
  $$ insert into public.contribution_tables (agency, effective_date, rows)
     values ('sss', '2040-03-01', '[{"from": 0, "to": null, "employee": {"kind": "fixed", "value": 1}, "employer": {"kind": "fixed", "value": 1}, "ec": 0}]') $$,
  '23514', 'The approved cutoff ending Mar 31, 2040 would use this version. Start it after that date.',
  'a new version can''t start before an approved cutoff that would use it');
select lives_ok(
  $$ insert into public.contribution_tables (agency, effective_date, rows)
     values ('sss', '2040-04-01', '[{"from": 0, "to": null, "employee": {"kind": "fixed", "value": 1}, "employer": {"kind": "fixed", "value": 1}, "ec": 0}]') $$,
  'a version starting after approved payroll can be added');
select lives_ok(
  $$ update public.contribution_tables set rows = '[{"from": 0, "to": null, "employee": {"kind": "fixed", "value": 2}, "employer": {"kind": "fixed", "value": 2}, "ec": 0}]'
     where agency = 'sss' and effective_date = '2040-04-01' $$,
  'an unused version can be fixed in place');
select throws_ok(
  $$ update public.contribution_tables set effective_date = '2040-03-01' where agency = 'sss' and effective_date = '2040-04-01' $$,
  '23514', null, 'an unused version can''t be moved back under approved payroll');
select throws_ok(
  $$ update public.withholding_tables set rows = rows where effective_date = '2023-01-01' $$,
  '23514', null, 'a withholding table an approved cutoff used is locked');
select throws_ok(
  $$ insert into public.withholding_tables (effective_date, rows) values ('2040-03-16', '[{"from": 0, "fixed": 0, "percent": 0}]') $$,
  '23514', null, 'a new withholding version can''t start before approved payroll that would use it');
reset role;

select * from finish();
rollback;
