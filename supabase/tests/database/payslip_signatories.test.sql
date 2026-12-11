-- The payslip's signatory names: only to Payroll View. The names come from the
-- Employer page (employer ticket 02).
-- Run with:  npx supabase test db
begin;
select plan(3);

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

-- The Admin test account signs Prepared by and gets a role with Payroll View only.
update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
update public.roles set archived_at = now() where lower(name) = 'payroll administrator';
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000098', 'Payroll Administrator');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000098', 'payroll', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000098' where email = 'admin-test@example.test';
update public.employer set prepared_by = (select user_id from public.admin_accounts where email = 'admin-test@example.test');

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is(
  (select display_name from public.payslip_signatories() where role_name = 'prepared_by'),
  (select display_name from public.admin_accounts where email = 'admin-test@example.test'),
  'Payroll View reads the Prepared by name');
reset role;
select set_config('request.jwt.claims', '', true);

delete from public.role_permissions where role_id = '00000000-0000-4000-a000-000000000098';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.payslip_signatories()), 0::bigint, 'without Payroll View, no names');
reset role;

set local role anon;
select throws_ok($$ select * from public.payslip_signatories() $$, '42501', null, 'signed-out visitors cannot call it');
reset role;

select * from finish();
rollback;
