-- Withholding tables and the minimum wage flag: access and rules.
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
select throws_ok($$ select count(*) from public.withholding_tables $$, '42501', null, 'signed-out visitors cannot read withholding tables');
reset role;

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is(
  (select rows -> 1 from public.withholding_tables where kind = 'semi_monthly' and effective_date = '2023-01-01'),
  '{"from": 10417, "fixed": 0, "percent": 15}'::jsonb,
  'the BIR 2023 semi-monthly table: 15% over ₱10,417');
select lives_ok(
  $$ insert into public.withholding_tables (effective_date, rows) values ('2030-01-01', '[{"from": 0, "fixed": 0, "percent": 0}]') $$,
  'Admin can add a table version');
select throws_ok(
  $$ insert into public.withholding_tables (effective_date, rows) values ('2030-01-01', '[{"from": 0, "fixed": 0, "percent": 0}]') $$,
  '23505', null, 'one version per start date');
select lives_ok(
  $$ update public.employees set employment_type = 'contractual' where employee_no = 'AEP-2022-002' $$,
  'Admin can set an employment type');
select throws_ok($$ delete from public.withholding_tables $$, '42501', null, 'nobody can hard-delete a withholding table');
select is(
  (select rows -> 2 from public.withholding_tables where kind = 'annual' and effective_date = '2023-01-01'),
  '{"from": 400000, "fixed": 22500, "percent": 20}'::jsonb,
  'TRAIN''s 2023 annual table: ₱22,500 + 20% over ₱400,000 (PAY-23)');
select lives_ok(
  $$ insert into public.withholding_tables (kind, effective_date, rows) values ('annual', '2030-01-01', '[{"from": 0, "fixed": 0, "percent": 0}]') $$,
  'an annual version can start on the same date as a semi-monthly one');
select throws_ok(
  $$ update public.withholding_tables set rows = '[{"from": 0, "fixed": 0, "percent": 0}]' where kind = 'annual' and effective_date = '2023-01-01' $$,
  '23514', null, 'an annual version an approved cutoff falls under is locked');
reset role;

select * from finish();
rollback;
