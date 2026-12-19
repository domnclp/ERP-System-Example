-- An account's email never changes (ACC-2). Accounts are invite-only (adr/0004): the
-- email the Super Admin added is the one that signs in. Without this, a signed-in admin
-- could ask Auth for a new email from the browser and confirm it from their own inbox;
-- a Google account with the new address would then sign in as them, and the Admins page
-- would still show the old email. Auth has no setting that turns email change off, so
-- the database refuses it, for Auth's own role too. A new email is a new account.
-- Deleting a used account still works: Auth blanks the email as it marks the row deleted (REC-1).
create function public.account_email_fixed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'An account''s email can''t change. Archive the account and add the new email as a new account.'
    using errcode = '23514';
end;
$$;

revoke execute on function public.account_email_fixed() from public, anon, authenticated;

create trigger account_email_fixed
before update on auth.users
for each row
when (
  new.deleted_at is null
  and (
    new.email is distinct from old.email
    -- The request for a change, before any link is opened.
    or (coalesce(new.email_change, '') <> '' and new.email_change is distinct from old.email_change)
  )
)
execute function public.account_email_fixed();
