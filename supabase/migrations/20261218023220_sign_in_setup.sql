-- Each account's sign-in setup for the Admins page (ACC-9): whether a password is set,
-- how many security keys, and whether the authenticator code is still on.
-- It reads Auth's own tables because Auth's admin API can't say whether a password
-- is set, and this takes one call for every admin in place of two per admin.
-- The Super Admin gets every account; any other admin past the second step gets
-- only their own row; anyone else gets nothing.
create function public.sign_in_setup()
returns table (
  user_id uuid,
  has_password boolean,
  security_keys integer,
  has_authenticator_code boolean,
  last_sign_in_at timestamptz,
  sign_in_blocked boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    a.user_id,
    coalesce(u.encrypted_password, '') <> '',
    (select count(*)::integer from auth.mfa_factors f
      where f.user_id = a.user_id and f.factor_type = 'webauthn' and f.status = 'verified'),
    exists (select 1 from auth.mfa_factors f
      where f.user_id = a.user_id and f.factor_type = 'totp' and f.status = 'verified'),
    u.last_sign_in_at,
    coalesce(u.banned_until > now(), false)
  from public.admin_accounts a
  join auth.users u on u.id = a.user_id
  where (select public.is_super_admin())
    or (coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2' and a.user_id = (select auth.uid()));
$$;

revoke execute on function public.sign_in_setup() from public, anon;
grant execute on function public.sign_in_setup() to authenticated;
