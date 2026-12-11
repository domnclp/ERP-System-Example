-- admin_names: other admins' names for the trail, to Payroll, Attendance, Inventory or Itinerary View.
-- Run with:  npx supabase test db
begin;
select plan(5);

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

-- The Admin test account gets a role with Payroll View only, no Users View.
update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
update public.roles set archived_at = now() where lower(name) = 'payroll viewer';
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000097', 'Payroll Viewer');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000097', 'payroll', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000097' where email = 'admin-test@example.test';
create temp table super_admin as
  select a.user_id, a.display_name from public.admin_accounts a join public.roles r on r.id = a.role_id
  where r.is_super_admin and a.archived_at is null limit 1;
grant select on super_admin to authenticated;

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is(
  (select count(*)::int from public.admin_accounts where user_id = (select user_id from super_admin)),
  0,
  'without Users View the Super Admin''s account row is hidden');
select is(
  (select display_name from public.admin_names(array[(select user_id from super_admin)])),
  (select display_name from super_admin),
  'Payroll View reads the Super Admin''s name through admin_names');
reset role;
select set_config('request.jwt.claims', '', true);

delete from public.role_permissions where role_id = '00000000-0000-4000-a000-000000000097';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is(
  (select count(*)::int from public.admin_names(array[(select user_id from super_admin)])),
  0,
  'without Payroll View admin_names gives nothing');
reset role;
select set_config('request.jwt.claims', '', true);

-- INV-11: the waiting counts page names who counted.
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000097', 'inventory', 'view');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is(
  (select display_name from public.admin_names(array[(select user_id from super_admin)])),
  (select display_name from super_admin),
  'Inventory View reads the name through admin_names');
reset role;

-- ITIN-10: the itinerary PDF names who prepared it.
delete from public.role_permissions where role_id = '00000000-0000-4000-a000-000000000097';
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000097', 'itinerary', 'view');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is(
  (select display_name from public.admin_names(array[(select user_id from super_admin)])),
  (select display_name from super_admin),
  'Itinerary View reads the name through admin_names');
reset role;

select * from finish();
rollback;
