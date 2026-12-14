-- The 2316's printed signer on the Employer (PAY-21): Payroll View reads it,
-- only the Super Admin changes it, and each part is at most 100 characters.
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

update public.admin_accounts set archived_at = null where email in ('admin-test@example.test', 'super-admin-test@example.test');
update public.employer set certificate_signer_name = 'Maria Santos', certificate_signer_title = 'Proprietress';

-- The Admin has Payroll View and Edit but isn't the Super Admin.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select certificate_signer_name from public.employer), 'Maria Santos', 'Payroll View reads the signer');
select is_empty($$ update public.employer set certificate_signer_name = 'Someone else' returning id $$, 'a Payroll Edit admin can''t change the signer');
reset role;
select set_config('request.jwt.claims', '', true);

select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok($$ update public.employer set certificate_signer_name = 'Ana Cruz', certificate_signer_title = 'Owner' $$, 'the Super Admin changes the signer');
select throws_ok($$ update public.employer set certificate_signer_name = repeat('a', 101) $$, '23514', null, 'a signer''s name is at most 100 characters');
select throws_ok($$ update public.employer set certificate_signer_title = repeat('a', 101) $$, '23514', null, 'a signer''s title is at most 100 characters');
reset role;

select * from finish();
rollback;
