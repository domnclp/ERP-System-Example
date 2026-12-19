-- Nobody changes their own record or its pay, the Super Admin included (ACC-3).
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(49);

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

-- Fixtures, written as trusted code. The Super Admin is linked to employee 01;
-- employee 02 is someone else. Each gets one row on every pay table.
update public.admin_accounts set employee_id = '00000000-0000-4000-d000-000000000001'
  where email = 'super-admin-test@example.test';
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000701', '2034-02-01', '2034-02-15', '2034-02-16');
create temp table who as
  select unnest(array['00000000-0000-4000-d000-000000000001', '00000000-0000-4000-d000-000000000002']::uuid[]) as id;
insert into public.adjustments (employee_id, cutoff_id, amount, reason)
  select id, '00000000-0000-4000-e000-000000000701', 100, 'Test' from who;
insert into public.cash_advances (employee_id, cutoff_id, days)
  select id, '00000000-0000-4000-e000-000000000701', 1 from who;
insert into public.employee_rates (employee_id, daily_rate, effective_date) select id, 1000, '2034-02-01' from who;
insert into public.employee_pay_basis (employee_id, basis, start_date) select id, 'fixed', '2034-02-01' from who;
insert into public.leave_entitlements (employee_id, year, days, kind) select id, 2034, 5, 'annual' from who;
insert into public.previous_employer_pay (employee_id, year, taxable_pay, tax_withheld) select id, 2034, 1000, 0 from who;
insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month)
  select id, 'sss_salary', 500, '2034-02-01', '2034-06-01' from who;
insert into public.employee_personal_details (employee_id, sex) select id, 'female' from who
  on conflict (employee_id) do update set sex = 'female';
insert into public.employee_private (employee_id) select id from who on conflict do nothing;
insert into public.maternity_leave_periods (employee_id, starts_on, days, filed_on) select id, '2034-03-01', 105, '2034-02-01' from who;
insert into public.confidential_leave_extensions (employee_id, year, extra_days, order_ref) select id, 2034, 5, 'Order 1' from who;
insert into public.deliveries (employee_id, delivered_on) select id, '2034-02-03' from who;
create temp table bale as select id, employee_id, updated_at from public.cash_advances
  where cutoff_id = '00000000-0000-4000-e000-000000000701';
create temp table maternity as select id, employee_id from public.maternity_leave_periods where starts_on = '2034-03-01';
grant select on who, bale, maternity to authenticated;

select pg_temp.act_as('super-admin-test@example.test', 'aal2');

-- Each pay table refuses their own record, also for the Super Admin (decision 2).
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason)
     values ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-e000-000000000701', 5000, 'Allowance') $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot add an adjustment to their own record');
select throws_ok(
  $$ update public.adjustments set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot remove their own adjustment');
select throws_ok(
  $$ update public.adjustments set employee_id = '00000000-0000-4000-d000-000000000001' where employee_id = '00000000-0000-4000-d000-000000000002' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot move someone else''s adjustment onto their own record');
select throws_ok(
  $$ insert into public.cash_advances (employee_id, cutoff_id, days)
     values ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-e000-000000000701', 2) $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot enter their own bale');
select throws_ok(
  $$ select public.decide_cash_advance(id, '00000000-0000-4000-e000-000000000701', updated_at, 'approved')
     from bale where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot decide their own bale');
select throws_ok(
  $$ insert into public.employee_rates (employee_id, daily_rate, effective_date)
     values ('00000000-0000-4000-d000-000000000001', 9000, '2034-02-08') $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot raise their own daily rate');
select throws_ok(
  $$ update public.employee_rates set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000001' and effective_date = '2034-02-01' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot archive their own daily rate');
select throws_ok(
  $$ insert into public.employee_pay_basis (employee_id, basis, start_date)
     values ('00000000-0000-4000-d000-000000000001', 'daily', '2034-03-01') $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot switch their own pay basis');
select throws_ok(
  $$ update public.employee_pay_basis set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000001' and start_date = '2034-02-01' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot archive their own pay basis switch');
select throws_ok(
  $$ insert into public.leave_entitlements (employee_id, year, days, kind)
     values ('00000000-0000-4000-d000-000000000001', 2035, 30, 'annual') $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot add their own leave entitlement');
select throws_ok(
  $$ update public.leave_entitlements set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000001' and year = 2034 $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot archive their own leave entitlement');
select throws_ok(
  $$ update public.previous_employer_pay set tax_withheld = 900 where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot change their own previous employer pay');
select throws_ok(
  $$ insert into public.previous_employer_pay (employee_id, year, taxable_pay, tax_withheld)
     values ('00000000-0000-4000-d000-000000000001', 2035, 1000, 900) $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot add their own previous employer pay');
select throws_ok(
  $$ update public.government_loans set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot archive their own government loan');
select throws_ok(
  $$ insert into public.government_loans (employee_id, kind, monthly_amount, first_month, last_month)
     values ('00000000-0000-4000-d000-000000000001', 'sss_calamity', 1, '2034-02-01', '2034-03-01') $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot add their own government loan');
select throws_ok(
  $$ insert into public.maternity_leave_periods (employee_id, starts_on, days, filed_on)
     values ('00000000-0000-4000-d000-000000000001', '2034-09-01', 105, '2034-02-01') $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot add their own maternity leave');
select throws_ok(
  $$ update public.maternity_leave_periods set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot archive their own maternity leave');
select throws_ok(
  $$ select public.add_maternity_pay(id, '00000000-0000-4000-e000-000000000701', 70000, 0)
     from maternity where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot add their own maternity pay');
select throws_ok(
  $$ insert into public.confidential_leave_extensions (employee_id, year, extra_days, order_ref)
     values ('00000000-0000-4000-d000-000000000001', 2034, 30, 'Order 2') $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot extend their own Confidential leave');
select throws_ok(
  $$ update public.confidential_leave_extensions set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot archive their own Confidential leave extension');
select throws_ok(
  $$ insert into public.deliveries (employee_id, delivered_on) values ('00000000-0000-4000-d000-000000000001', '2034-02-04') $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot add their own delivery');
select throws_ok(
  $$ update public.deliveries set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'an admin cannot archive their own delivery');

-- The record itself (decision 3).
select throws_ok(
  $$ update public.employees set hire_date = '2010-01-01' where id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Employees access.',
  'an admin cannot change their own employee record');
select throws_ok(
  $$ update public.employees set archived_at = now() where id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Employees access.',
  'an admin cannot archive their own employee record');
select throws_ok(
  $$ update public.employee_personal_details set solo_parent = true where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Employees access.',
  'an admin cannot change their own personal details');
select throws_ok(
  $$ update public.employee_private set tin = '123-456-789-000' where employee_id = '00000000-0000-4000-d000-000000000001' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Employees access.',
  'an admin cannot change their own government ID numbers');

-- Someone else's record and pay.
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason)
     values ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-e000-000000000701', 500, 'Allowance') $$,
  'an admin adds an adjustment for someone else');
select lives_ok(
  $$ select public.decide_cash_advance(id, '00000000-0000-4000-e000-000000000701', updated_at, 'approved')
     from bale where employee_id = '00000000-0000-4000-d000-000000000002' $$,
  'an admin decides someone else''s bale');
select lives_ok(
  $$ update public.employee_rates set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000002' and effective_date = '2034-02-01' $$,
  'an admin archives someone else''s daily rate');
select lives_ok(
  $$ update public.employee_pay_basis set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000002' and start_date = '2034-02-01' $$,
  'an admin archives someone else''s pay basis switch');
select lives_ok(
  $$ update public.leave_entitlements set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000002' and year = 2034 $$,
  'an admin archives someone else''s leave entitlement');
select lives_ok(
  $$ update public.previous_employer_pay set tax_withheld = 900 where employee_id = '00000000-0000-4000-d000-000000000002' $$,
  'an admin changes someone else''s previous employer pay');
select lives_ok(
  $$ update public.government_loans set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000002' $$,
  'an admin archives someone else''s government loan');
select lives_ok(
  $$ select public.add_maternity_pay(id, '00000000-0000-4000-e000-000000000701', 70000, 0)
     from maternity where employee_id = '00000000-0000-4000-d000-000000000002' $$,
  'an admin adds someone else''s maternity pay');
select lives_ok(
  $$ update public.confidential_leave_extensions set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000002' $$,
  'an admin archives someone else''s Confidential leave extension');
select lives_ok(
  $$ update public.deliveries set archived_at = now() where employee_id = '00000000-0000-4000-d000-000000000002' $$,
  'an admin archives someone else''s delivery');
select lives_ok(
  $$ update public.employees set contact_number = '09171234567' where id = '00000000-0000-4000-d000-000000000002' $$,
  'an admin changes someone else''s employee record');
select lives_ok(
  $$ update public.employee_personal_details set solo_parent = false where employee_id = '00000000-0000-4000-d000-000000000002' $$,
  'an admin changes someone else''s personal details');
select lives_ok(
  $$ update public.employee_private set tin = '123-456-789-000' where employee_id = '00000000-0000-4000-d000-000000000002' $$,
  'an admin changes someone else''s government ID numbers');

-- The Super Admin can't link or change their own account's record (decision 6).
select throws_ok(
  $$ update public.admin_accounts set employee_id = null where email = 'super-admin-test@example.test' $$,
  '42501', 'You can''t change your own account''s employee record. Ask another Super Admin.',
  'the Super Admin cannot unlink their own record');
select throws_ok(
  $$ update public.admin_accounts set employee_id = '00000000-0000-4000-d000-000000000002' where email = 'super-admin-test@example.test' $$,
  '42501', 'You can''t change your own account''s employee record. Ask another Super Admin.',
  'the Super Admin cannot link their own account to another record');
select lives_ok(
  $$ update public.admin_accounts set employee_id = '00000000-0000-4000-d000-000000000002' where email = 'admin-test@example.test' $$,
  'the Super Admin links another account');
select lives_ok(
  $$ update public.admin_accounts set display_name = 'Super Admin' where email = 'super-admin-test@example.test' $$,
  'the Super Admin still changes the rest of their own account');
reset role;

-- The Admin role, now linked to employee 02, holds Payroll Edit.
select set_config('request.jwt.claims', '', true);
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason)
     values ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-e000-000000000701', 5000, 'Allowance') $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Payroll access.',
  'another admin cannot add an adjustment to their own record');
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason)
     values ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-e000-000000000701', 500, 'Allowance') $$,
  'and enters the Super Admin''s pay');
select throws_ok(
  $$ update public.employees set contact_number = '09170000000' where id = '00000000-0000-4000-d000-000000000002' $$,
  '42501', 'You can''t change your own pay or employee record. Ask another admin with Employees access.',
  'another admin cannot change their own employee record');
reset role;

-- Trusted code isn't blocked (decision 9).
select set_config('request.jwt.claims', '', true);
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason)
     values ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-e000-000000000701', 100, 'Trusted') $$,
  'trusted code writes a linked employee''s pay');
select lives_ok(
  $$ update public.admin_accounts set employee_id = '00000000-0000-4000-d000-000000000003' where email = 'super-admin-test@example.test' $$,
  'trusted code links the Super Admin''s account');

-- Printing your own documents changes nothing and stays allowed (decision 4).
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select is(
  (select count(*) from pg_trigger where tgrelid in ('public.certificate_prints'::regclass, 'public.report_downloads'::regclass)
     and tgname like '%not_own%'),
  0::bigint, 'downloads have no own-record guard');
reset role;

select * from finish();
rollback;
