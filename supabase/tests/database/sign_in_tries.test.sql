-- The wait after wrong passwords and wrong authenticator codes (ACC-2, ADR 0013):
-- sign_in_try() through password_try() and code_try(), sign_in_try_right(), and the trigger
-- that makes an authenticator challenge start expired.
-- Run with:  npx supabase test db
begin;
select plan(33);

insert into auth.users (id, email, encrypted_password) values
  ('00000000-0000-4000-a000-00000000d001', 'guessed@example.test', 'a-hash'),
  ('00000000-0000-4000-a000-00000000d002', 'other@example.test', 'a-hash'),
  ('00000000-0000-4000-a000-00000000d003', 'google-only@example.test', null);

insert into auth.mfa_factors (id, user_id, factor_type, status, friendly_name, secret, created_at, updated_at) values
  ('00000000-0000-4000-a000-0000000000f1', '00000000-0000-4000-a000-00000000d001', 'totp', 'verified', 'app', 's', now(), now()),
  ('00000000-0000-4000-a000-0000000000f2', '00000000-0000-4000-a000-00000000d001', 'webauthn', 'verified', 'key', null, now(), now()),
  ('00000000-0000-4000-a000-0000000000f3', '00000000-0000-4000-a000-00000000d002', 'totp', 'unverified', 'new app', 's', now(), now());

-- One password try for the guessed account: the minutes to wait.
create function pg_temp.pw(p_email text default 'guessed@example.test') returns integer
language sql as $$ select wait_minutes from public.password_try(p_email) $$;

-- now() stands still inside a test, so this moves the account's times back instead.
create function pg_temp.pass_time(p_interval interval) returns void
language sql as $$
  update public.sign_in_tries
  set last_try_at = last_try_at - p_interval, wait_until = wait_until - p_interval
  where user_id = '00000000-0000-4000-a000-00000000d001';
$$;

create function pg_temp.wait_minutes(p_step text default 'password') returns numeric
language sql as $$
  select extract(epoch from wait_until - now()) / 60
  from public.sign_in_tries where user_id = '00000000-0000-4000-a000-00000000d001' and step = p_step;
$$;

-- A challenge as Supabase Auth makes one. Returns whether it is usable (not expired).
create function pg_temp.challenge(p_id text, p_factor text) returns boolean
language sql as $$
  insert into auth.mfa_challenges (id, factor_id, created_at, ip_address)
  values (('00000000-0000-4000-a000-0000000000' || p_id)::uuid, ('00000000-0000-4000-a000-0000000000' || p_factor)::uuid, now(), '127.0.0.1')
  returning created_at > now() - interval '1 minute';
$$;

-- The password count.
select is(pg_temp.pw('nobody@example.test'), null, 'an email with no account counts nothing');
select is(pg_temp.pw('google-only@example.test'), null, 'nor does an account with no password');
select is(pg_temp.pw(' Guessed@Example.test '), 0, 'the 1st try goes ahead, whatever the capitals');
select pg_temp.pw(), pg_temp.pw(), pg_temp.pw();
select is(pg_temp.wait_minutes(), null::numeric, '4 tries start no wait');
select public.sign_in_try_right('00000000-0000-4000-a000-00000000d001', 'password');
select is_empty($$select 1 from public.sign_in_tries$$, 'a right password clears the count');

select pg_temp.pw(), pg_temp.pw(), pg_temp.pw(), pg_temp.pw();
select is(pg_temp.pw(), 0, 'the 5th try in a row is still checked');
select is(pg_temp.wait_minutes(), 1::numeric, 'and starts a 1-minute wait');
select is(pg_temp.pw(), 1, 'during the wait the answer is the minutes left');
select results_eq(
  $$select wrong_tries, pg_temp.wait_minutes() from public.sign_in_tries where step = 'password'$$,
  $$values (5, 1::numeric)$$,
  'tries during the wait don''t count or lengthen it'
);
select is(pg_temp.pw('other@example.test'), 0, 'another account isn''t held up');

select pg_temp.pass_time('1 minute');
select pg_temp.pw();
select is(pg_temp.wait_minutes(), 2::numeric, 'a try after the wait doubles it');
select pg_temp.pass_time('2 minutes');
select pg_temp.pw();
select pg_temp.pass_time('4 minutes');
select pg_temp.pw();
select pg_temp.pass_time('8 minutes');
select pg_temp.pw();
select is(pg_temp.wait_minutes(), 15::numeric, 'after 4 and 8 minutes the wait is 15');
update public.sign_in_tries set wrong_tries = 500, wait_until = now() where step = 'password';
select pg_temp.pw();
select is(pg_temp.wait_minutes(), 15::numeric, 'and it never passes 15 minutes');

select pg_temp.pass_time('24 hours 1 minute');
select pg_temp.pw();
select is(
  (select wrong_tries from public.sign_in_tries where user_id = '00000000-0000-4000-a000-00000000d001' and step = 'password'),
  1, 'after 24 hours with no try the count starts again'
);

-- Authenticator challenges. Until the app's server has checked a first code they are left
-- alone, so the app that was live before still works. The sequence keeps its value after a
-- rollback, so set it both ways here.
select setval('public.code_checks_through_server', 1, false);
select ok(pg_temp.challenge('c0', 'f1'), 'before the server checks its first code, a challenge is left alone');
select setval('public.code_checks_through_server', 1, true);
select ok(not pg_temp.challenge('c1', 'f1'), 'a challenge for an authenticator app starts expired');
select ok(pg_temp.challenge('c2', 'f2'), 'a security key''s challenge is left alone');
select ok(pg_temp.challenge('c3', 'f3'), 'so is the first code of an authenticator app being set up');

select is(
  public.code_try('00000000-0000-4000-a000-00000000d001', '00000000-0000-4000-a000-0000000000c1'),
  0, 'a counted code try goes ahead'
);
select ok(
  (select created_at = now() from auth.mfa_challenges where id = '00000000-0000-4000-a000-0000000000c1'),
  'and makes its challenge usable'
);
select is(pg_temp.wait_minutes('code'), null::numeric, 'the code has its own count, apart from the password''s');
select throws_ok(
  $$select public.code_try('00000000-0000-4000-a000-00000000d002', '00000000-0000-4000-a000-0000000000c1')$$,
  'P0001', null, 'a challenge of another account is refused'
);
select throws_ok(
  $$select public.code_try('00000000-0000-4000-a000-00000000d001', '00000000-0000-4000-a000-0000000000c2')$$,
  'P0001', null, 'and so is a security key''s challenge'
);

select public.code_try('00000000-0000-4000-a000-00000000d001', '00000000-0000-4000-a000-0000000000c1') from generate_series(1, 4);
select pg_temp.challenge('c4', 'f1');
select is(
  public.code_try('00000000-0000-4000-a000-00000000d001', '00000000-0000-4000-a000-0000000000c4'),
  1, 'after 5 code tries in a row the next one waits'
);
select ok(
  (select created_at < now() - interval '1 day' from auth.mfa_challenges where id = '00000000-0000-4000-a000-0000000000c4'),
  'and its challenge stays expired'
);

-- Who can reach it.
set local role service_role;
select lives_ok(
  $$select public.password_try('other@example.test'), public.sign_in_try_right('00000000-0000-4000-a000-00000000d002', 'password')$$,
  'the server can count a try and clear the count'
);
select throws_ok(
  $$select public.sign_in_try('00000000-0000-4000-a000-00000000d002', 'password')$$,
  '42501', null, 'but only through password_try() and code_try()'
);
reset role;
set local role authenticated;
select throws_ok($$select public.password_try('guessed@example.test')$$, '42501', null, 'an admin can''t count a try');
select throws_ok(
  $$select public.sign_in_try_right('00000000-0000-4000-a000-00000000d001', 'code')$$,
  '42501', null, 'or clear a count'
);
select throws_ok(
  $$select public.code_try('00000000-0000-4000-a000-00000000d001', '00000000-0000-4000-a000-0000000000c4')$$,
  '42501', null, 'or make a challenge usable'
);
select throws_ok($$select * from public.sign_in_tries$$, '42501', null, 'or read the tries');
reset role;
set local role anon;
select throws_ok($$select public.password_try('guessed@example.test')$$, '42501', null, 'visitors who aren''t signed in can''t count a try');
select throws_ok($$select * from public.sign_in_tries$$, '42501', null, 'or read the tries');

select * from finish();
rollback;
