-- clear_generated_password(): a new account starts with no password (ACC-2).
-- Run with:  npx supabase test db
begin;
select plan(5);

insert into auth.users (id, email, encrypted_password, last_sign_in_at) values
  ('00000000-0000-4000-a000-00000000c001', 'new@example.test', 'random', null),
  ('00000000-0000-4000-a000-00000000c002', 'other-new@example.test', 'random', null),
  ('00000000-0000-4000-a000-00000000c003', 'signed-in@example.test', 'chosen', '2026-12-01 01:00+00');

set local role service_role;
select lives_ok(
  $$select public.clear_generated_password(id) from (values
    ('00000000-0000-4000-a000-00000000c001'::uuid),
    ('00000000-0000-4000-a000-00000000c003'::uuid)) v(id)$$,
  'the server can call it'
);
reset role;

select is(
  (select encrypted_password from auth.users where id = '00000000-0000-4000-a000-00000000c001'),
  null, 'the new account has no password'
);
select results_eq(
  $$select encrypted_password::text from auth.users
    where id in ('00000000-0000-4000-a000-00000000c002', '00000000-0000-4000-a000-00000000c003') order by id$$,
  $$values ('random'), ('chosen')$$,
  'other accounts, and an account that has signed in, keep theirs'
);

set local role authenticated;
select throws_ok(
  $$select public.clear_generated_password('00000000-0000-4000-a000-00000000c002')$$,
  '42501', null, 'an admin can''t call it'
);
reset role;
set local role anon;
select throws_ok(
  $$select public.clear_generated_password('00000000-0000-4000-a000-00000000c002')$$,
  '42501', null, 'visitors who aren''t signed in can''t call it'
);

select * from finish();
rollback;
