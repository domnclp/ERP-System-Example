-- A new account has no password until its admin sets one (ACC-2). Supabase Auth gives an
-- account made without a password a random one that nobody sees, and sign_in_setup()
-- then reads "Password set". Auth's admin API can't remove it, so this does.
-- Only an account that has never signed in, so it can't take away a password an admin chose.
create function public.clear_generated_password(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update auth.users
  set encrypted_password = null
  where id = p_user_id and last_sign_in_at is null;
$$;

revoke execute on function public.clear_generated_password(uuid) from public, anon, authenticated;
grant execute on function public.clear_generated_password(uuid) to service_role;

-- Once, for the accounts made before this. Keeps a password its admin set (Auth's log says so)
-- and the local test accounts', which scripts/dev-accounts.mjs sets. An account that has signed in
-- is cleared only when the log holds its last sign-in: without the log, we can't tell, so it stays.
update auth.users u
set encrypted_password = null
from public.admin_accounts a
where a.user_id = u.id
  and u.encrypted_password is not null
  and u.email not like '%@example.test'
  and (u.last_sign_in_at is null or exists (
    select 1 from auth.audit_log_entries l
    where l.payload ->> 'actor_id' = u.id::text
      and l.created_at >= u.last_sign_in_at - interval '1 minute'
  ))
  and not exists (
    select 1 from auth.audit_log_entries l
    where l.payload ->> 'action' = 'user_updated_password'
      and l.payload ->> 'actor_id' = u.id::text
  );
