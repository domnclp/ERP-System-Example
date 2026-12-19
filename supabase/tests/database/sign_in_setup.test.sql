-- sign_in_setup(): each account's password, security keys and authenticator code,
-- for the Admins page (ACC-9). Only the Super Admin sees everyone.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(7);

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

-- Two admins, written as trusted code. Keys has no password, two verified keys, and
-- an unverified key and code that don't count. Code has a password, a verified code,
-- an unverified key, and sign-in blocked.
insert into auth.users (id, email, encrypted_password, last_sign_in_at, banned_until) values
  ('00000000-0000-4000-a000-00000000b001', 'keys@example.test', null, '2026-12-01 01:00+00', null),
  ('00000000-0000-4000-a000-00000000b002', 'code@example.test', 'hashed', null, now() + interval '1 day');
insert into public.admin_accounts (user_id, email, display_name, role_id) values
  ('00000000-0000-4000-a000-00000000b001', 'keys@example.test', 'Keys Admin', '00000000-0000-4000-a000-000000000002'),
  ('00000000-0000-4000-a000-00000000b002', 'code@example.test', 'Code Admin', '00000000-0000-4000-a000-000000000002');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at) values
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000b001', 'Key 1', 'webauthn', 'verified', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000b001', 'Key 2', 'webauthn', 'verified', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000b001', 'Key 3', 'webauthn', 'unverified', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000b001', 'App', 'totp', 'unverified', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000b002', 'App', 'totp', 'verified', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000b002', 'Key', 'webauthn', 'unverified', now(), now());
create temp table t_accounts as select count(*) as n from public.admin_accounts;
create temp table t_admin as select id from auth.users where email = 'admin-test@example.test';
grant select on t_accounts, t_admin to authenticated;

select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select results_eq(
  $$select user_id, has_password, security_keys, has_authenticator_code, last_sign_in_at, sign_in_blocked
    from public.sign_in_setup()
    where user_id in ('00000000-0000-4000-a000-00000000b001', '00000000-0000-4000-a000-00000000b002')
    order by user_id$$,
  $$values
    ('00000000-0000-4000-a000-00000000b001'::uuid, false, 2, false, '2026-12-01 01:00+00'::timestamptz, false),
    ('00000000-0000-4000-a000-00000000b002'::uuid, true, 0, true, null::timestamptz, true)$$,
  'the Super Admin sees each account''s setup, counting verified keys and codes only'
);
select is(
  (select count(*) from public.sign_in_setup()),
  (select n from t_accounts),
  'the Super Admin gets every account'
);

reset role;
select pg_temp.act_as('admin-test@example.test', 'aal2');
select results_eq(
  $$select user_id from public.sign_in_setup()$$,
  $$select id from t_admin$$,
  'another admin gets only their own row'
);

reset role;
select pg_temp.act_as('code@example.test', 'aal2');
select results_eq(
  $$select security_keys, has_authenticator_code from public.sign_in_setup()$$,
  $$values (0, true)$$,
  'an admin''s own row has their own setup'
);

reset role;
select pg_temp.act_as('super-admin-test@example.test', 'aal1');
select is_empty($$select * from public.sign_in_setup()$$, 'the Super Admin before the second step gets nothing');

reset role;
select pg_temp.act_as('admin-test@example.test', 'aal1');
select is_empty($$select * from public.sign_in_setup()$$, 'an admin before the second step gets nothing');

reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok($$select * from public.sign_in_setup()$$, '42501', null, 'visitors who aren''t signed in can''t call it');

select * from finish();
rollback;
