-- Admins, Employer and Roles (the users module) offers View only, and only the
-- Super Admin changes accounts, roles and permissions (ACC-5).
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(12);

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

update public.admin_accounts set archived_at = null where email in ('admin-test@example.test', 'super-admin-test@example.test', 'no-access-test@example.test');
-- The Admin holds a role with Users View and nothing else.
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000096', 'Users viewer');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000096', 'users', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000096' where email = 'admin-test@example.test';

-- Only View exists for this module.
select throws_ok(
  $$ insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000096', 'users', 'edit') $$,
  '23514', null, 'a role cannot hold Users Edit');
select throws_ok(
  $$ insert into public.permission_grants (user_id, module, action) select user_id, 'users', 'create' from public.admin_accounts where email = 'admin-test@example.test' $$,
  '23514', null, 'an admin cannot be given Users Create');

-- Users View reads but changes nothing.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.roles where is_super_admin), 1::bigint, 'Users View reads the roles');
select is((select count(*) from public.employer), 1::bigint, 'Users View reads the Employer without Payroll View');
update public.admin_accounts set role_id = (select id from public.roles where is_super_admin) where user_id = auth.uid();
select throws_ok(
  $$ insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000096', 'payroll', 'approve') $$,
  '42501', null, 'Users View cannot add a permission to a role');
select throws_ok(
  $$ insert into public.permission_grants (user_id, module, action) values (auth.uid(), 'payroll', 'export') $$,
  '42501', null, 'Users View cannot give an extra permission');
select throws_ok(
  $$ insert into public.roles (name) values ('Made by a viewer') $$,
  '42501', null, 'Users View cannot add a role');
update public.employer set email = 'viewer@example.test';
reset role;
select set_config('request.jwt.claims', '', true);
select is(
  (select role_id from public.admin_accounts where email = 'admin-test@example.test'),
  '00000000-0000-4000-a000-000000000096'::uuid,
  'Users View cannot make itself Super Admin');
select isnt((select email from public.employer), 'viewer@example.test', 'Users View cannot change the Employer');

-- No Users View and no Payroll View: no Employer.
update public.roles set archived_at = null where id = (select role_id from public.admin_accounts where email = 'no-access-test@example.test');
delete from public.role_permissions where role_id = (select role_id from public.admin_accounts where email = 'no-access-test@example.test');
select pg_temp.act_as('no-access-test@example.test', 'aal2');
select is((select count(*) from public.employer), 0::bigint, 'without Users View or Payroll View the Employer stays hidden');
reset role;
select set_config('request.jwt.claims', '', true);

-- The Super Admin still changes roles and access.
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000096', 'payroll', 'view') $$,
  'the Super Admin adds a permission to a role');
select lives_ok(
  $$ update public.admin_accounts set role_id = (select id from public.roles where name = 'Admin' and archived_at is null) where email = 'admin-test@example.test' $$,
  'the Super Admin changes an admin''s role');
reset role;

select * from finish();
rollback;
