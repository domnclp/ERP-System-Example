-- REC-3: government ID numbers, home address and birthday need Employees View
-- or Payroll View. Attendance View reads the employee, without them.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(8);

create function pg_temp.act_as(p_email text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', (select id from auth.users where email = p_email), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
create temp table t as select (select id from public.employees where archived_at is null order by employee_no limit 1) as e;
grant select on t to authenticated;
insert into public.employee_private (employee_id, tin, birth_date, home_address)
values ((select e from t), '123-456-789-000', '1990-01-01', '1 Test Street')
on conflict (employee_id) do update set tin = excluded.tin, birth_date = excluded.birth_date, home_address = excluded.home_address;

insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000e1', 'Gate (test)');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-0000000000e1', 'attendance', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000e1' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test');
select is((select count(*)::int from public.employees where id = (select e from t)), 1, 'Attendance View reads the employee');
select is((select count(*)::int from public.employee_private), 0, 'but no government ID, address or birthday');
update public.employee_private set tin = '999-999-999-999' where employee_id = (select e from t);
select throws_ok(
  $$ insert into public.employee_private (employee_id) values ((select e from t)) $$,
  '42501', null, 'and cannot add one');
reset role;
select set_config('request.jwt.claims', '', true);
select is((select tin from public.employee_private where employee_id = (select e from t)), '123-456-789-000', 'nor change one');

update public.role_permissions set module = 'payroll' where role_id = '00000000-0000-4000-a000-0000000000e1';
select pg_temp.act_as('admin-test@example.test');
select is((select tin from public.employee_private where employee_id = (select e from t)), '123-456-789-000', 'Payroll View reads them');
reset role;
select set_config('request.jwt.claims', '', true);

update public.role_permissions set module = 'employees' where role_id = '00000000-0000-4000-a000-0000000000e1';
select pg_temp.act_as('admin-test@example.test');
select is((select tin from public.employee_private where employee_id = (select e from t)), '123-456-789-000', 'Employees View reads them');
select throws_ok($$ delete from public.employee_private $$, '42501', null, 'nobody hard-deletes them');
reset role;
select set_config('request.jwt.claims', '', true);

set local role anon;
select throws_ok($$ select * from public.employee_private $$, '42501', null, 'signed-out visitors cannot read them');
reset role;

select * from finish();
rollback;
