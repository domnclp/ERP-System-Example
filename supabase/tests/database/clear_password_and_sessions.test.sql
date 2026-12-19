-- clear_password_and_sessions(): a second-step reset leaves Google as the only way in (ACC-9).
-- Run with:  npx supabase test db
begin;
select plan(6);

insert into auth.users (id, email, encrypted_password, last_sign_in_at) values
  ('00000000-0000-4000-a000-00000000d001', 'reset@example.test', 'chosen', '2026-12-01 01:00+00'),
  ('00000000-0000-4000-a000-00000000d002', 'other@example.test', 'chosen', '2026-12-01 01:00+00');
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-4000-a000-00000000d011', '00000000-0000-4000-a000-00000000d001', now(), now()),
  ('00000000-0000-4000-a000-00000000d012', '00000000-0000-4000-a000-00000000d001', now(), now()),
  ('00000000-0000-4000-a000-00000000d013', '00000000-0000-4000-a000-00000000d002', now(), now());
insert into auth.refresh_tokens (token, user_id, session_id, created_at, updated_at) values
  ('reset-token', '00000000-0000-4000-a000-00000000d001', '00000000-0000-4000-a000-00000000d011', now(), now());

set local role service_role;
select lives_ok(
  $$select public.clear_password_and_sessions('00000000-0000-4000-a000-00000000d001')$$,
  'the server can call it'
);
reset role;

select is(
  (select encrypted_password from auth.users where id = '00000000-0000-4000-a000-00000000d001'),
  null, 'the account has no password, even one its admin chose'
);
select is_empty(
  $$select 1 from auth.sessions where user_id = '00000000-0000-4000-a000-00000000d001'
    union all select 1 from auth.refresh_tokens where token = 'reset-token'$$,
  'every open sign-in of the account ends, with its refresh tokens'
);
select results_eq(
  $$select u.encrypted_password::text, (select count(*)::integer from auth.sessions s where s.user_id = u.id)
    from auth.users u where u.id = '00000000-0000-4000-a000-00000000d002'$$,
  $$values ('chosen', 1)$$,
  'another account keeps its password and its sign-in'
);

set local role authenticated;
select throws_ok(
  $$select public.clear_password_and_sessions('00000000-0000-4000-a000-00000000d002')$$,
  '42501', null, 'an admin can''t call it'
);
reset role;
set local role anon;
select throws_ok(
  $$select public.clear_password_and_sessions('00000000-0000-4000-a000-00000000d002')$$,
  '42501', null, 'visitors who aren''t signed in can''t call it'
);

select * from finish();
rollback;
