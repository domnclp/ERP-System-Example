-- account_email_fixed: an account's email never changes (ACC-2).
-- Run with:  npx supabase test db
begin;
select plan(5);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-00000000e001', 'fixed@example.test'),
  ('00000000-0000-4000-a000-00000000e002', 'used@example.test');

-- The trigger fires for every role. Auth's own role makes each change, from the browser
-- or the admin API, and the test can't switch to it, so scripts/check-data-api.mjs asks Auth itself.

select throws_ok(
  $$update auth.users set email = 'moved@example.test' where id = '00000000-0000-4000-a000-00000000e001'$$,
  '23514', 'An account''s email can''t change. Archive the account and add the new email as a new account.',
  'an account''s email can''t change'
);
select throws_ok(
  $$update auth.users set email_change = 'moved@example.test', email_change_token_new = 'token'
    where id = '00000000-0000-4000-a000-00000000e001'$$,
  '23514', null, 'an email change can''t be started'
);
select lives_ok(
  $$update auth.users set encrypted_password = 'new', banned_until = now() + interval '1 day', last_sign_in_at = now()
    where id = '00000000-0000-4000-a000-00000000e001'$$,
  'other changes to an account still work'
);
-- How Auth soft-deletes a used account (REC-1).
select lives_ok(
  $$update auth.users set email = 'hashed', deleted_at = now() where id = '00000000-0000-4000-a000-00000000e002'$$,
  'deleting a used account still blanks its email'
);

select is(
  (select email::text from auth.users where id = '00000000-0000-4000-a000-00000000e001'),
  'fixed@example.test', 'the email is unchanged'
);

select * from finish();
rollback;
