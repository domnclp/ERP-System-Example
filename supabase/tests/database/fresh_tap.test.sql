-- A fresh tap (ACC-2, ADR 0012): an admin with a security key changes their sign-in setup
-- only after tapping a key they already have, for that one change. A stolen sign-in can't.
-- An admin who still has only the authenticator code enters a fresh code instead.
-- Run with:  npx supabase test db
begin;
select plan(57);

-- Supabase Auth makes these changes as its own database role. The tests can't become that
-- role, so this setting puts the same guard on their writes.
create function pg_temp.as_auth() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('app.acting_as_auth', 'on', true);
end $$;
-- Trusted SQL: a migration, or one of our own functions.
create function pg_temp.as_trusted() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('app.acting_as_auth', 'off', true);
end $$;
-- The admin's browser calling the database with their session. The thief has the same one.
create function pg_temp.as_session(p_user uuid, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('app.acting_as_auth', 'off', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', p_user, 'role', 'authenticated', 'aal', p_aal, 'session_id', '00000000-0000-4000-a000-0000000051a1')::text, true);
  set local role authenticated;
end $$;
-- Auth hands the browser a key challenge.
create function pg_temp.challenge(p_id uuid, p_factor uuid) returns void language sql as $$
  insert into auth.mfa_challenges (id, factor_id, created_at, ip_address) values (p_id, p_factor, now(), '127.0.0.1');
$$;
-- The key answers and Auth accepts it: Auth deletes the challenge and writes it on the key's row.
create function pg_temp.key_answers(p_id uuid, p_factor uuid, p_type text default 'request') returns void language plpgsql as $$
begin
  perform pg_temp.as_auth();
  delete from auth.mfa_challenges where id = p_id;
  update auth.mfa_factors
     set last_webauthn_challenge_data = jsonb_build_object('type', p_type, 'challenge', jsonb_build_object('challenge_id', p_id, 'factor_id', p_factor))
   where id = p_factor;
end $$;
-- The authenticator code checks out: Auth keeps the challenge and marks it verified.
create function pg_temp.code_answers(p_id uuid) returns void language plpgsql as $$
begin
  perform pg_temp.as_auth();
  update auth.mfa_challenges set verified_at = now() where id = p_id;
end $$;
create function pg_temp.credential(p_id text) returns jsonb language sql as $$ select jsonb_build_object('id', p_id) $$;

-- Mara has three keys and two open sign-ins. Cody has only an authenticator code. Nia is new.
-- Reset has a key and no open sign-in, as after a second-step reset. Gone gets deleted.
insert into auth.users (id, email, encrypted_password) values
  ('00000000-0000-4000-a000-00000000f001', 'mara-tap@example.test', null),
  ('00000000-0000-4000-a000-00000000f002', 'cody-tap@example.test', null),
  ('00000000-0000-4000-a000-00000000f003', 'nia-tap@example.test', null),
  ('00000000-0000-4000-a000-00000000f004', 'reset-tap@example.test', null),
  ('00000000-0000-4000-a000-00000000f005', 'gone-tap@example.test', null);
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-4000-a000-0000000051a1', '00000000-0000-4000-a000-00000000f001', now(), now()),
  ('00000000-0000-4000-a000-0000000051a2', '00000000-0000-4000-a000-00000000f001', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000f002', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000f003', now(), now()),
  (gen_random_uuid(), '00000000-0000-4000-a000-00000000f005', now(), now());
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, web_authn_credential) values
  ('00000000-0000-4000-a000-0000000000a1', '00000000-0000-4000-a000-00000000f001', 'Blue key', 'webauthn', 'verified', now(), now(), pg_temp.credential('a1')),
  ('00000000-0000-4000-a000-0000000000a2', '00000000-0000-4000-a000-00000000f001', 'Spare key', 'webauthn', 'verified', now(), now(), pg_temp.credential('a2')),
  ('00000000-0000-4000-a000-0000000000a3', '00000000-0000-4000-a000-00000000f001', 'Old key', 'webauthn', 'verified', now(), now(), pg_temp.credential('a3')),
  ('00000000-0000-4000-a000-0000000000b1', '00000000-0000-4000-a000-00000000f001', 'New key', 'webauthn', 'unverified', now(), now(), null),
  ('00000000-0000-4000-a000-0000000000b2', '00000000-0000-4000-a000-00000000f001', 'Thief key', 'webauthn', 'unverified', now(), now(), null),
  ('00000000-0000-4000-a000-0000000000b3', '00000000-0000-4000-a000-00000000f001', 'Thief app', 'totp', 'unverified', now(), now(), null),
  ('00000000-0000-4000-a000-0000000000c1', '00000000-0000-4000-a000-00000000f002', 'App', 'totp', 'verified', now(), now(), null),
  ('00000000-0000-4000-a000-0000000000c2', '00000000-0000-4000-a000-00000000f002', 'First key', 'webauthn', 'unverified', now(), now(), null),
  ('00000000-0000-4000-a000-0000000000d1', '00000000-0000-4000-a000-00000000f003', 'First key', 'webauthn', 'unverified', now(), now(), null),
  ('00000000-0000-4000-a000-0000000000e1', '00000000-0000-4000-a000-00000000f004', 'Lost key', 'webauthn', 'verified', now(), now(), pg_temp.credential('e1')),
  ('00000000-0000-4000-a000-0000000000e2', '00000000-0000-4000-a000-00000000f005', 'Gone key', 'webauthn', 'verified', now(), now(), pg_temp.credential('e2'));

-- 1. The attack: a stolen sign-in, no tap.
select pg_temp.as_auth();
select throws_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000b2'$$,
  '42501', null, 'no tap: a stolen sign-in can''t add a security key');
select throws_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000b3'$$,
  '42501', null, 'no tap: it can''t enrol an authenticator code');
select throws_ok($$insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (gen_random_uuid(), '00000000-0000-4000-a000-00000000f001', 'Codes', 'totp', 'verified', now(), now())$$,
  '42501', null, 'no tap: it can''t add a second step that starts out verified');
select throws_ok($$delete from auth.mfa_factors where id = '00000000-0000-4000-a000-0000000000a1'$$,
  '42501', null, 'no tap: it can''t remove a key');
select throws_ok($$update auth.users set encrypted_password = 'thief' where id = '00000000-0000-4000-a000-00000000f001'$$,
  '42501', null, 'no tap: it can''t set a password through Auth');
select throws_ok($$update auth.mfa_factors set web_authn_credential = pg_temp.credential('thief') where id = '00000000-0000-4000-a000-0000000000a1'$$,
  '42501', null, 'no tap: it can''t swap the key behind a second step');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001');
select throws_ok($$select public.set_own_password('thief thief thief thief')$$,
  '42501', null, 'no tap: it can''t set a password through set_own_password');

-- 2. A sign-in tap is tied to no change, so it opens nothing.
select pg_temp.as_trusted();
select pg_temp.challenge('00000000-0000-4000-a000-00000000c000', '00000000-0000-4000-a000-0000000000a1');
select pg_temp.key_answers('00000000-0000-4000-a000-00000000c000', '00000000-0000-4000-a000-0000000000a1');
select throws_ok($$delete from auth.mfa_factors where id = '00000000-0000-4000-a000-0000000000a1'$$,
  '42501', null, 'after a sign-in tap: still can''t remove a key');
select throws_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000b2'$$,
  '42501', null, 'after a sign-in tap: still can''t add a key');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001');
select throws_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c000', 'password', repeat('t', 32))$$,
  '42501', null, 'a challenge the key already answered can''t be tied to a change afterwards');
select throws_ok($$select public.set_own_password('thief thief thief thief', '00000000-0000-4000-a000-00000000c000', repeat('t', 32))$$,
  '42501', null, 'a sign-in challenge''s id doesn''t save a password');

-- 3. Who can start a fresh tap.
select pg_temp.as_trusted();
select pg_temp.challenge('00000000-0000-4000-a000-00000000c001', '00000000-0000-4000-a000-0000000000a1');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f002');
select throws_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c001', 'password', repeat('s', 32))$$,
  '42501', null, 'another admin can''t use Mara''s challenge');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001', 'aal1');
select throws_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c001', 'password', repeat('s', 32))$$,
  '42501', null, 'a sign-in without its second step can''t start one');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001');
select throws_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c001', 'remove', repeat('s', 32), '00000000-0000-4000-a000-0000000000c1')$$,
  '42501', null, 'a removal must name one of the admin''s own second steps');
select throws_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c001', 'password', 'short')$$,
  '42501', null, 'the browser''s secret must be long');
select throws_ok($$select count(*) from public.fresh_taps$$, '42501', null, 'no session reads the fresh taps');
set local role anon;
select throws_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c001', 'password', repeat('s', 32))$$,
  '42501', null, 'signed-out visitors can''t start one');

-- 4. Removing a key: the tap names the key, works once, and only after the key answers.
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001');
select lives_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c001', 'remove', repeat('s', 32), '00000000-0000-4000-a000-0000000000a3')$$,
  'Mara ties a challenge to removing her old key');
select throws_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c001', 'password', repeat('t', 32))$$,
  '23505', null, 'a challenge is tied once: the thief can''t tie it again');
select pg_temp.as_auth();
select throws_ok($$delete from auth.mfa_factors where id = '00000000-0000-4000-a000-0000000000a3'$$,
  '42501', null, 'tied but not tapped yet: the removal is refused');
select pg_temp.key_answers('00000000-0000-4000-a000-00000000c001', '00000000-0000-4000-a000-0000000000a1');
select throws_ok($$delete from auth.mfa_factors where id = '00000000-0000-4000-a000-0000000000a1'$$,
  '42501', null, 'the tap is for the old key: another key can''t be removed on it');
select throws_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000b2'$$,
  '42501', null, 'a tap to remove doesn''t add a key');
select lives_ok($$delete from auth.mfa_factors where id = '00000000-0000-4000-a000-0000000000a3'$$,
  'with the tap, the old key is removed');
select throws_ok($$delete from auth.mfa_factors where id = '00000000-0000-4000-a000-0000000000a2'$$,
  '42501', null, 'the tap is used up');

-- 5. A tap older than five minutes.
select pg_temp.as_trusted();
select pg_temp.challenge('00000000-0000-4000-a000-00000000c002', '00000000-0000-4000-a000-0000000000a1');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001');
select public.start_fresh_tap('00000000-0000-4000-a000-00000000c002', 'remove', repeat('s', 32), '00000000-0000-4000-a000-0000000000a2');
select pg_temp.key_answers('00000000-0000-4000-a000-00000000c002', '00000000-0000-4000-a000-0000000000a1');
select pg_temp.as_trusted();
update public.fresh_taps set tapped_at = now() - interval '6 minutes' where challenge_id = '00000000-0000-4000-a000-00000000c002';
select pg_temp.as_auth();
select throws_ok($$delete from auth.mfa_factors where id = '00000000-0000-4000-a000-0000000000a2'$$,
  '42501', null, 'a tap older than five minutes is refused');

-- 6. Adding a key: tap first, then name the one new key with the browser's secret.
select pg_temp.as_trusted();
select pg_temp.challenge('00000000-0000-4000-a000-00000000c003', '00000000-0000-4000-a000-0000000000a1');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001');
select public.start_fresh_tap('00000000-0000-4000-a000-00000000c003', 'add_key', repeat('s', 32));
select throws_ok($$select public.name_new_key('00000000-0000-4000-a000-00000000c003', repeat('s', 32), '00000000-0000-4000-a000-0000000000b1', 'mq70Xoi_Dmf-98')$$,
  '42501', null, 'a new key can''t be named before the tap');
select pg_temp.key_answers('00000000-0000-4000-a000-00000000c003', '00000000-0000-4000-a000-0000000000a1');
select throws_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000b2'$$,
  '42501', null, 'the thief can''t slip its own key in after Mara''s tap');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001');
-- Auth shows an answered challenge's id to the session, so the thief knows it. Not the secret.
select throws_ok($$select public.name_new_key('00000000-0000-4000-a000-00000000c003', repeat('t', 32), '00000000-0000-4000-a000-0000000000b2', 'thief')$$,
  '42501', null, 'the thief can''t name its own key without the browser''s secret');
select lives_ok($$select public.name_new_key('00000000-0000-4000-a000-00000000c003', repeat('s', 32), '00000000-0000-4000-a000-0000000000b1', 'mq70Xoi_Dmf-98')$$,
  'Mara names her new key');
select throws_ok($$select public.name_new_key('00000000-0000-4000-a000-00000000c003', repeat('s', 32), '00000000-0000-4000-a000-0000000000b2', 'thief')$$,
  '42501', null, 'a tap names one key, once');
select pg_temp.as_auth();
select lives_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000b1'$$,
  'Auth marks the named key verified');
select throws_ok($$update auth.mfa_factors set web_authn_credential = pg_temp.credential('thief') where id = '00000000-0000-4000-a000-0000000000b1'$$,
  '42501', null, 'the thief can''t finish Mara''s new key with a key of its own');
-- Auth stores the id in standard base64; the browser reported base64url.
select lives_ok($$update auth.mfa_factors set web_authn_credential = pg_temp.credential('mq70Xoi/Dmf+98=') where id = '00000000-0000-4000-a000-0000000000b1'$$,
  'Auth saves the key Mara named');
select throws_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000b2'$$,
  '42501', null, 'the tap is used up: no second key on it');

-- 7. A password: set_own_password with the tap's secret.
select pg_temp.as_trusted();
select pg_temp.challenge('00000000-0000-4000-a000-00000000c004', '00000000-0000-4000-a000-0000000000a1');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001');
select public.start_fresh_tap('00000000-0000-4000-a000-00000000c004', 'password', repeat('s', 32));
select pg_temp.key_answers('00000000-0000-4000-a000-00000000c004', '00000000-0000-4000-a000-0000000000a1');
select throws_ok($$update auth.users set encrypted_password = 'thief' where id = '00000000-0000-4000-a000-00000000f001'$$,
  '42501', null, 'after Mara''s tap, Auth still can''t save a password for the thief');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f001');
select throws_ok($$select public.set_own_password('thief thief thief thief', '00000000-0000-4000-a000-00000000c004', repeat('t', 32))$$,
  '42501', null, 'the thief knows the challenge id but not the secret');
select throws_ok($$select public.set_own_password('too short', '00000000-0000-4000-a000-00000000c004', repeat('s', 32))$$,
  '23514', null, 'a password under 15 characters is refused');
select lives_ok($$select public.set_own_password('four random words here', '00000000-0000-4000-a000-00000000c004', repeat('s', 32))$$,
  'Mara saves her password');
select throws_ok($$select public.set_own_password('another four words here', '00000000-0000-4000-a000-00000000c004', repeat('s', 32))$$,
  '42501', null, 'the password tap is used up');
select pg_temp.as_trusted();
select is(
  (select encrypted_password = extensions.crypt('four random words here', encrypted_password) and encrypted_password like '$2a$10$%'
     from auth.users where id = '00000000-0000-4000-a000-00000000f001'),
  true, 'the password is stored as Auth hashes it');
select results_eq(
  $$select id from auth.sessions where user_id = '00000000-0000-4000-a000-00000000f001'$$,
  $$values ('00000000-0000-4000-a000-0000000051a1'::uuid)$$,
  'saving a password ends the admin''s other sign-ins');

-- 8. What must still work.
select pg_temp.as_auth();
select lives_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000d1';
  update auth.mfa_factors set web_authn_credential = pg_temp.credential('d1') where id = '00000000-0000-4000-a000-0000000000d1'$$,
  'first set-up: a new admin adds their first key with no tap');

-- 9. Cody has only an authenticator code: a fresh code stands in for the tap.
select pg_temp.as_trusted();
select pg_temp.challenge('00000000-0000-4000-a000-00000000c0a0', '00000000-0000-4000-a000-0000000000c1');
-- A sign-in with the code is tied to no change.
select pg_temp.code_answers('00000000-0000-4000-a000-00000000c0a0');
select throws_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000c2'$$,
  '42501', null, 'code only, no fresh code: a stolen sign-in can''t add a security key');
select throws_ok($$delete from auth.mfa_factors where id = '00000000-0000-4000-a000-0000000000c1'$$,
  '42501', null, 'code only, no fresh code: it can''t remove the authenticator code');
select throws_ok($$update auth.users set encrypted_password = 'thief' where id = '00000000-0000-4000-a000-00000000f002'$$,
  '42501', null, 'code only: Auth can''t save a password');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f002');
select throws_ok($$select public.set_own_password('thief thief thief thief')$$,
  '42501', null, 'code only, no fresh code: it can''t set a password');
select throws_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c0a0', 'password', repeat('t', 32))$$,
  '42501', null, 'a code check that Auth already answered can''t be tied to a change');
select pg_temp.as_trusted();
select pg_temp.challenge('00000000-0000-4000-a000-00000000c0a1', '00000000-0000-4000-a000-0000000000c1');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f002');
select public.start_fresh_tap('00000000-0000-4000-a000-00000000c0a1', 'password', repeat('s', 32));
select pg_temp.code_answers('00000000-0000-4000-a000-00000000c0a1');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f002');
select lives_ok($$select public.set_own_password('four random words here', '00000000-0000-4000-a000-00000000c0a1', repeat('s', 32))$$,
  'Cody saves a password after a fresh code');
-- Saving it ended Cody's other sign-ins. Sign in again, so the guard still applies.
select pg_temp.as_trusted();
insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), '00000000-0000-4000-a000-00000000f002', now(), now());
select pg_temp.challenge('00000000-0000-4000-a000-00000000c0a2', '00000000-0000-4000-a000-0000000000c1');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f002');
select public.start_fresh_tap('00000000-0000-4000-a000-00000000c0a2', 'add_key', repeat('s', 32));
select pg_temp.code_answers('00000000-0000-4000-a000-00000000c0a2');
select throws_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000c2'$$,
  '42501', null, 'after Cody''s fresh code, a key nobody named still can''t be added');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f002');
select public.name_new_key('00000000-0000-4000-a000-00000000c0a2', repeat('s', 32), '00000000-0000-4000-a000-0000000000c2', 'c2');
select pg_temp.as_auth();
select lives_ok($$update auth.mfa_factors set status = 'verified' where id = '00000000-0000-4000-a000-0000000000c2';
  update auth.mfa_factors set web_authn_credential = pg_temp.credential('c2') where id = '00000000-0000-4000-a000-0000000000c2'$$,
  'Cody adds his first key after a fresh code');
-- Cody has a key now, so his code no longer stands in for it.
select pg_temp.as_trusted();
select pg_temp.challenge('00000000-0000-4000-a000-00000000c0a3', '00000000-0000-4000-a000-0000000000c1');
select pg_temp.as_session('00000000-0000-4000-a000-00000000f002');
select throws_ok($$select public.start_fresh_tap('00000000-0000-4000-a000-00000000c0a3', 'password', repeat('s', 32))$$,
  '42501', null, 'an admin with a key can''t use the authenticator code for a fresh tap');
select pg_temp.as_auth();
select throws_ok($$update auth.users set encrypted_password = 'thief' where id = '00000000-0000-4000-a000-00000000f004'$$,
  '42501', null, 'during a reset: Auth can''t save a password for an account that still has a key, sign-in open or not');
select lives_ok($$delete from auth.mfa_factors where id = '00000000-0000-4000-a000-0000000000e1'$$,
  'the secret key removes a key once every sign-in has ended (second-step reset)');
select lives_ok($$delete from auth.users where id = '00000000-0000-4000-a000-00000000f005'$$,
  'deleting an account takes its keys with it');
select lives_ok($$update auth.users set encrypted_password = null where id = '00000000-0000-4000-a000-00000000f001'$$,
  'clearing a password isn''t guarded');
select lives_ok($$update auth.mfa_factors set last_webauthn_challenge_data = '{"type": "request", "challenge": {"challenge_id": "not-a-uuid"}}'
  where id = '00000000-0000-4000-a000-0000000000a1'$$,
  'a sign-in never fails on recording a tap');
select pg_temp.as_trusted();
select lives_ok($$update auth.users set encrypted_password = 'trusted' where id = '00000000-0000-4000-a000-00000000f001'$$,
  'trusted SQL (a migration, our own functions) isn''t guarded');

select * from finish();
rollback;
