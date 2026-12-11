-- Personal details (REC-7): Employees View reads them, Employees Edit writes them.
-- Deliveries and Confidential leave extensions (REC-7, PAY-27): only Payroll Approve.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(15);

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
create temp table t as select (select id from public.employees order by employee_no limit 1) as e;
grant select on t to authenticated;
-- db:year fills in everyone's details; start this employee without any.
delete from public.employee_personal_details where employee_id = (select e from t);

set local role anon;
select throws_ok($$ select count(*) from public.employee_personal_details $$, '42501', null, 'signed-out visitors cannot read personal details');
select throws_ok($$ select count(*) from public.deliveries $$, '42501', null, 'signed-out visitors cannot read deliveries');
select throws_ok($$ select count(*) from public.confidential_leave_extensions $$, '42501', null, 'signed-out visitors cannot read extensions');
reset role;

-- A role with Payroll Approve.
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000fc', 'Approver (test)');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-0000000000fc', 'payroll', 'approve');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000fc' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.deliveries (employee_id, delivered_on, note) values ((select e from t), '2026-04-01', 'Birth certificate received') $$,
  'Payroll Approve can record a delivery');
select lives_ok(
  $$ update public.deliveries set archived_at = now() where employee_id = (select e from t) $$,
  'Payroll Approve can archive a delivery');
select throws_ok($$ delete from public.deliveries $$, '42501', null, 'nobody can hard-delete a delivery');
select lives_ok(
  $$ insert into public.confidential_leave_extensions (employee_id, year, extra_days, order_ref) values ((select e from t), 2026, 5, 'PO-2026-001') $$,
  'Payroll Approve can enter extra Confidential leave days');
select throws_ok($$ delete from public.confidential_leave_extensions $$, '42501', null, 'nobody can hard-delete an extension');
reset role;

-- Employees View and Edit without Payroll Approve. Set up as the database owner, so clear the claims first.
select set_config('request.jwt.claims', '', true);
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000fd', 'Records Clerk (test)');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-0000000000fd', 'employees', 'view'),
  ('00000000-0000-4000-a000-0000000000fd', 'employees', 'edit'),
  ('00000000-0000-4000-a000-0000000000fd', 'payroll', 'view'),
  ('00000000-0000-4000-a000-0000000000fd', 'payroll', 'edit');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000fd'
  where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.employee_personal_details (employee_id, sex, civil_status, solo_parent, solo_parent_id_no, solo_parent_id_expires)
     values ((select e from t), 'male', 'married', true, 'SP-123', '2027-01-31') $$,
  'Employees Edit can set personal details');
select is((select count(*) from public.employee_personal_details where employee_id = (select e from t)), 1::bigint, 'Employees View reads personal details');
select throws_ok(
  $$ update public.employee_personal_details set solo_parent = false where employee_id = (select e from t) $$,
  '23514', null, 'a solo parent ID is kept only for a solo parent');
select throws_ok($$ delete from public.employee_personal_details $$, '42501', null, 'nobody can hard-delete personal details');
select is((select count(*) from public.deliveries), 0::bigint, 'no Payroll Approve, no deliveries');
select is((select count(*) from public.confidential_leave_extensions), 0::bigint, 'Employees View reads no extensions');
select throws_ok(
  $$ insert into public.deliveries (employee_id, delivered_on) values ((select e from t), '2026-05-01') $$,
  '42501', null, 'no Payroll Approve, cannot record a delivery');
reset role;

select * from finish();
rollback;
