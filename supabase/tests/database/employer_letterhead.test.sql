-- The certificate's letterhead (PAY-25, leave-and-leavers ticket 05): Employees View
-- reads it through employer_letterhead() without Payroll View, the Employer itself stays
-- Payroll View only, and only the Super Admin changes the phone numbers and email.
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

update public.admin_accounts set archived_at = null where email in ('admin-test@example.test', 'super-admin-test@example.test');
update public.admin_accounts set display_name = 'Ana Cruz' where email = 'super-admin-test@example.test';
update public.employer set business_name = 'Example ERP', address = 'Sample City',
  phone_numbers = '(02) 8123 4567 / 0917 123 4567', email = 'office@example.test',
  approved_by = (select user_id from public.admin_accounts where email = 'super-admin-test@example.test');
insert into public.roles (id, name) values
  ('00000000-0000-4000-a000-000000000095', 'Employees viewer'),
  ('00000000-0000-4000-a000-000000000096', 'Payroll editor');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-000000000095', 'employees', 'view'),
  ('00000000-0000-4000-a000-000000000096', 'payroll', 'view'), ('00000000-0000-4000-a000-000000000096', 'payroll', 'edit');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000095' where email = 'admin-test@example.test';

-- Employees View alone
select pg_temp.act_as('admin-test@example.test', 'aal2');
select results_eq(
  $$ select business_name, address, phone_numbers, email, approved_by_name from public.employer_letterhead() $$,
  $$ values ('Example ERP', 'Sample City', '(02) 8123 4567 / 0917 123 4567', 'office@example.test',
       'Ana Cruz') $$,
  'Employees View reads the letterhead without Payroll View');
select is((select count(*) from public.employer), 0::bigint, 'the Employer itself still needs Payroll View');
reset role;
select set_config('request.jwt.claims', '', true);

update public.employer set business_name = null, registered_name = 'Maria Santos Cruz';
update public.admin_accounts set archived_at = now() where email = 'super-admin-test@example.test';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select results_eq(
  $$ select business_name, approved_by_name from public.employer_letterhead() $$,
  $$ values ('Maria Santos Cruz', null::text) $$,
  'the registered name stands in for a missing business name, and an archived signatory drops out');
reset role;
select set_config('request.jwt.claims', '', true);
update public.admin_accounts set archived_at = null where email = 'super-admin-test@example.test';

-- Without Employees View
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000096' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is_empty($$ select * from public.employer_letterhead() $$, 'without Employees View the letterhead isn''t given');
select is_empty($$ update public.employer set phone_numbers = '0917 000 0000' returning id $$, 'a Payroll Edit admin can''t change the phone numbers');
select is_empty($$ update public.employer set email = 'other@example.test' returning id $$, 'a Payroll Edit admin can''t change the email');
reset role;
select set_config('request.jwt.claims', '', true);

-- The Super Admin
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok($$ update public.employer set phone_numbers = '0917 765 4321', email = 'hr@example.test' $$, 'the Super Admin changes the phone numbers and email');
select throws_ok($$ update public.employer set phone_numbers = repeat('1', 101) $$, '23514', null, 'phone numbers are at most 100 characters');
select throws_ok($$ update public.employer set email = 'not an email' $$, '23514', null, 'an email needs a name, an @ and a domain');
reset role;

select * from finish();
rollback;
