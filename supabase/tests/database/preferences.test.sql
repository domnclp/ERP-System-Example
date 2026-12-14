-- Admin preferences: each admin reads and changes only their own.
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

delete from public.admin_preferences;
insert into public.admin_preferences (user_id, theme)
  select id, 'dark' from auth.users where email = 'super-admin-test@example.test';

set local role anon;
select throws_ok($$ select count(*) from public.admin_preferences $$, '42501', null, 'signed-out visitors cannot read preferences');
reset role;

-- The Admin test account, which has no Users permissions.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.admin_preferences), 0::bigint, 'an admin sees nobody else''s preferences');
select lives_ok(
  $$ insert into public.admin_preferences (user_id, theme) values (auth.uid(), 'light') $$,
  'an admin can save their own theme');
select lives_ok(
  $$ update public.admin_preferences set theme = 'dark' where user_id = auth.uid() $$,
  'an admin can change their own theme');
select throws_ok(
  $$ insert into public.admin_preferences (user_id, theme)
     select id, 'light' from auth.users where email = 'super-admin-test@example.test' $$,
  '42501', null, 'an admin cannot save someone else''s theme');
select throws_ok(
  $$ update public.admin_preferences set theme = 'sepia' where user_id = auth.uid() $$,
  '23514', null, 'the theme is system, light or dark');
reset role;

select is(
  (select theme from public.admin_preferences p join auth.users u on u.id = p.user_id where u.email = 'super-admin-test@example.test'),
  'dark', 'the other admin''s theme is untouched');

select * from finish();
rollback;
