-- The audit log records a change to an admin's sign-in setup (REC-4, ACC-2): a security key
-- or authenticator code added or removed, and a password set or changed.
-- Run with:  npx supabase test db
begin;
select plan(12);

-- What the log holds for an account, oldest first.
create function pg_temp.entries(p_user uuid) returns table (action text, key text, subject text, actor_name text, by_self boolean, source text)
language sql as $$
  select action, coalesce(new, old) ->> 'name', subject, actor_name, actor_id = p_user, source
    from public.audit_log where record_id = p_user::text and action <> 'insert' order by id;
$$;
create function pg_temp.entry_count(p_user uuid) returns integer
language sql as $$ select count(*)::integer from pg_temp.entries(p_user) $$;

-- Mara is signed in. Reset has no sign-in left, as after a second-step reset. Gone gets deleted.
-- Visitor has no account.
insert into auth.users (id, email, encrypted_password) values
  ('00000000-0000-4000-a000-00000000d001', 'mara@example.test', null),
  ('00000000-0000-4000-a000-00000000d002', 'reset@example.test', null),
  ('00000000-0000-4000-a000-00000000d003', 'gone@example.test', null),
  ('00000000-0000-4000-a000-00000000d004', 'visitor@example.test', null);
insert into public.admin_accounts (user_id, email, display_name, role_id, archived_at) values
  ('00000000-0000-4000-a000-00000000d001', 'mara@example.test', 'Mara Admin', '00000000-0000-4000-a000-000000000002', null),
  ('00000000-0000-4000-a000-00000000d002', 'reset@example.test', 'Reset Admin', '00000000-0000-4000-a000-000000000002', null),
  ('00000000-0000-4000-a000-00000000d003', 'gone@example.test', 'Gone Admin', '00000000-0000-4000-a000-000000000002', now());
insert into auth.sessions (id, user_id, created_at, updated_at) values
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000d001', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000d003', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000d004', now(), now());
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at) values
  ('00000000-0000-4000-a000-00000000e001', '00000000-0000-4000-a000-00000000d001', 'Blue key', 'webauthn', 'unverified', now(), now()),
  ('00000000-0000-4000-a000-00000000e002', '00000000-0000-4000-a000-00000000d001', 'Phone app', 'totp', 'unverified', now(), now()),
  ('00000000-0000-4000-a000-00000000e003', '00000000-0000-4000-a000-00000000d001', 'Cancelled key', 'webauthn', 'unverified', now(), now()),
  ('00000000-0000-4000-a000-00000000e004', '00000000-0000-4000-a000-00000000d002', 'Old key', 'webauthn', 'verified', now(), now()),
  ('00000000-0000-4000-a000-00000000e005', '00000000-0000-4000-a000-00000000d003', 'Gone key', 'webauthn', 'verified', now(), now()),
  ('00000000-0000-4000-a000-00000000e006', '00000000-0000-4000-a000-00000000d004', 'Visitor key', 'webauthn', 'unverified', now(), now());

select is(pg_temp.entry_count('00000000-0000-4000-a000-00000000d001'), 0, 'a half-finished key or code isn''t logged');

update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-00000000e001';
select results_eq(
  $$select * from pg_temp.entries('00000000-0000-4000-a000-00000000d001')$$,
  $$values ('security_key_added', 'Blue key', 'Mara Admin', 'Mara Admin', true, 'app')$$,
  'a key Auth has checked is logged with its name, under the account''s own admin');

update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-00000000e002';
update auth.mfa_factors set updated_at = now() where user_id = '00000000-0000-4000-a000-00000000d001';
select results_eq(
  $$select action, key from pg_temp.entries('00000000-0000-4000-a000-00000000d001') offset 1$$,
  $$values ('authenticator_code_added', 'Phone app')$$,
  'an authenticator code is logged once, and a later change to the row adds nothing');

update auth.users set encrypted_password = 'first' where id = '00000000-0000-4000-a000-00000000d001';
update auth.users set encrypted_password = 'second' where id = '00000000-0000-4000-a000-00000000d001';
update auth.users set last_sign_in_at = now() where id = '00000000-0000-4000-a000-00000000d001';
select results_eq(
  $$select action, subject, by_self from pg_temp.entries('00000000-0000-4000-a000-00000000d001') offset 2$$,
  $$values ('password_set', 'Mara Admin', true), ('password_changed', 'Mara Admin', true)$$,
  'a first password and a changed one are logged; signing in is not');

update auth.users set encrypted_password = null where id = '00000000-0000-4000-a000-00000000d001';
select is(pg_temp.entry_count('00000000-0000-4000-a000-00000000d001'), 4, 'clearing a password adds no entry');
select is((select count(*)::integer from public.audit_log where old::text like '%first%' or new::text like '%second%'), 0,
  'the password itself is never in the log');

delete from auth.mfa_factors where id in ('00000000-0000-4000-a000-00000000e001', '00000000-0000-4000-a000-00000000e002');
select results_eq(
  $$select action, key, by_self from pg_temp.entries('00000000-0000-4000-a000-00000000d001') offset 4$$,
  $$values ('security_key_removed', 'Blue key', true), ('authenticator_code_removed', 'Phone app', true)$$,
  'a signed-in admin removing a key or the authenticator code is logged');

delete from auth.mfa_factors where id = '00000000-0000-4000-a000-00000000e003';
select is(pg_temp.entry_count('00000000-0000-4000-a000-00000000d001'), 6, 'clearing a half-finished key adds no entry');

delete from auth.mfa_factors where id = '00000000-0000-4000-a000-00000000e004';
select is(pg_temp.entry_count('00000000-0000-4000-a000-00000000d002'), 0,
  'a second-step reset ends every sign-in first, so its keys aren''t logged one by one');

update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-00000000e006';
update auth.users set encrypted_password = 'visitor' where id = '00000000-0000-4000-a000-00000000d004';
select is(pg_temp.entry_count('00000000-0000-4000-a000-00000000d004'), 0, 'someone with no account isn''t logged');

delete from auth.users where id = '00000000-0000-4000-a000-00000000d003';
select results_eq(
  $$select action from pg_temp.entries('00000000-0000-4000-a000-00000000d003')$$,
  $$values ('delete')$$,
  'a deleted account logs its delete, not each key');

select throws_ok(
  $$insert into public.audit_log (table_name, action, source) values ('admin_accounts', 'password_read', 'app')$$,
  '23514', null, 'the log takes only the actions it knows');

select * from finish();
rollback;
