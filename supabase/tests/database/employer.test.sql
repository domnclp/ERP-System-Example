-- The Employer record and the payslip signatures (employer tickets 01 and 02):
-- who can read and change it, and which names a payslip gets.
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

update public.admin_accounts set archived_at = null where email in ('admin-test@example.test', 'super-admin-test@example.test');
-- The Admin account signs Approved by; a spare archived admin to try picking.
update public.employer set approved_by = (select user_id from public.admin_accounts where email = 'admin-test@example.test'), prepared_by = null;
-- The signer holds a role named Proprietress (Payroll View and Edit), so
-- renaming that role would blank the old role-name lookup.
update public.roles set archived_at = now() where lower(name) = 'proprietress';
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000097', 'Proprietress');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-000000000097', 'payroll', 'view'), ('00000000-0000-4000-a000-000000000097', 'payroll', 'edit');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000097' where email = 'admin-test@example.test';

-- Reading
set local role anon;
select throws_ok($$ select * from public.employer $$, '42501', null, 'signed-out visitors cannot read the Employer');
reset role;

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.employer), 1::bigint, 'Payroll View reads the Employer');
-- Changing: the Admin has Payroll Edit but isn't the Super Admin.
select is_empty($$ update public.employer set tin = '123-456-789-000' returning id $$, 'a Payroll Edit admin can''t change it');
select is_empty($$ update public.employer set office_place_id = 'ChIJOfficeTest123' returning id $$, 'only the Super Admin changes the Office place (ITIN-8)');
select throws_ok($$ insert into public.employer (id) values (true) $$, '42501', null, 'nobody adds a second Employer');
select throws_ok($$ delete from public.employer $$, '42501', null, 'nobody deletes the Employer');
-- Signatures
select is(
  (select display_name from public.payslip_signatories() where role_name = 'approved_by'),
  (select display_name from public.admin_accounts where email = 'admin-test@example.test'),
  'Approved by is the admin picked on the Employer page');
reset role;
select set_config('request.jwt.claims', '', true);

select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok($$ update public.employer set tin = '123-456-789-000', zip_code = '1000', rdo_code = '45' $$, 'the Super Admin changes it');
select lives_ok($$ update public.employer set office_place_id = 'ChIJOfficeTest123' $$, 'the Super Admin sets the Office place');
select throws_ok($$ update public.employer set office_place_id = 'Our office, Sample City' $$, '23514', null, 'the Office place is a place ID, never a name or address');
select throws_ok($$ update public.employer set zip_code = '10000' $$, '23514', null, 'a ZIP code is 4 digits');
select throws_ok($$ update public.employer set sss_no = '03-91A' $$, '23514', null, 'an agency number is digits and dashes');
reset role;
select set_config('request.jwt.claims', '', true);

-- Renaming a role no longer touches the signature; archiving the signatory drops it.
update public.roles set name = 'Owner' where id = '00000000-0000-4000-a000-000000000097';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.payslip_signatories() where role_name = 'approved_by'), 1::bigint, 'renaming the Proprietress role keeps the signature');
reset role;
select set_config('request.jwt.claims', '', true);

update public.admin_accounts set archived_at = now() where email = 'admin-test@example.test';
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select is((select count(*) from public.payslip_signatories() where role_name = 'approved_by'), 0::bigint, 'an archived signatory drops out');
select throws_ok(
  $$ update public.employer set prepared_by = (select user_id from public.admin_accounts where email = 'admin-test@example.test') $$,
  '23514', null, 'an archived admin can''t be picked');
reset role;

select * from finish();
rollback;
