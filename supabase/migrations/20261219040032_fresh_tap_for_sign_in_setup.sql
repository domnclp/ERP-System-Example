-- ACC-2, ADR 0012: an admin who has a security key changes their sign-in setup only with a
-- fresh tap of a key they already have. An admin who still has only the authenticator code
-- enters a fresh code instead: the same steps, with a code challenge (record_fresh_code). A stolen sign-in (a copied session cookie) is a full
-- sign-in to Supabase Auth, which would let it add its own key, remove the admin's keys or
-- set a password. Auth asks for no new proof, and the browser calls Auth directly, so the
-- check lives here, on Auth's own tables.
--
-- How a fresh tap works:
--   1. The browser asks Auth for a key challenge, as at sign-in.
--   2. Before Auth checks the answer, start_fresh_tap() ties that challenge to one change:
--      a new key, removing this key or code, or a new password.
--   3. Auth checks the key's answer and records it on the key's row. record_fresh_tap() sees
--      that and marks the fresh tap as tapped.
--   4. For a new key, name_new_key() then names the one key the tap is for. Auth clears
--      half-added keys at every tap, so the new key can only be started after it.
--   5. The change goes through once, within five minutes, and only if it is the one named.
-- A sign-in tap is never tied to a change, so it opens nothing. The thief shares the admin's
-- session, so nothing here depends on which session asks. The tap names the change. Where the
-- change can't be named before the tap (a new key, a password), the browser that made the tap
-- holds a secret it chose, and finishing the change needs it. Auth shows an answered
-- challenge's id to the whole session (in the user's factors), so the id alone proves nothing.

create table public.fresh_taps (
  -- Auth's own id for the key challenge. Auth deletes its row once the key answers.
  challenge_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose text not null check (purpose in ('add_key', 'remove', 'password')),
  -- add_key: the new key, once name_new_key() has named it. remove: the key or
  -- authenticator code to remove.
  factor_id uuid,
  -- add_key: the new key's own id as the browser reports it, so no other key fits.
  credential_id text,
  -- SHA-256 of a random secret the browser chose. It stays in that page's memory.
  secret_hash bytea not null,
  created_at timestamptz not null default now(),
  tapped_at timestamptz,
  used_at timestamptz,
  check (purpose <> 'password' or factor_id is null),
  check (purpose <> 'remove' or factor_id is not null),
  check (purpose = 'add_key' or credential_id is null),
  check ((factor_id is null) = (credential_id is null) or purpose <> 'add_key')
);

-- Only the functions below read or write it.
alter table public.fresh_taps enable row level security;
revoke all on public.fresh_taps from public, anon, authenticated, service_role;

-- Step 2: ties a key challenge to one change. The admin's own full sign-in only.
create function public.start_fresh_tap(p_challenge_id uuid, p_purpose text, p_secret text, p_factor_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'Sign in again with your second step, then try again.' using errcode = '42501';
  end if;

  if length(coalesce(p_secret, '')) < 32 then
    raise exception 'Couldn''t start the key check. Reload the page and try again.' using errcode = '42501';
  end if;

  -- Auth's own challenge, not yet answered, for one of this admin's security keys. Until the
  -- key answers, only the browser that asked for the challenge knows its id. An admin who has
  -- no key yet answers with their authenticator code instead (a fresh code).
  if not exists (
    select from auth.mfa_challenges c
      join auth.mfa_factors f on f.id = c.factor_id
     where c.id = p_challenge_id and c.verified_at is null and f.user_id = v_user and f.status = 'verified'
       and (f.factor_type = 'webauthn'
         or (f.factor_type = 'totp' and not exists (
           select from auth.mfa_factors k
            where k.user_id = v_user and k.factor_type = 'webauthn' and k.status = 'verified'
         )))
  ) then
    raise exception 'That check has ended. Try again.' using errcode = '42501';
  end if;

  if p_purpose = 'remove' then
    if not exists (
      select from auth.mfa_factors f where f.id = p_factor_id and f.user_id = v_user and f.status = 'verified'
    ) then
      raise exception 'That key or authenticator app is no longer on your account. Reload the page.' using errcode = '42501';
    end if;
  elsif p_purpose in ('add_key', 'password') then
    p_factor_id := null;
  else
    raise exception 'Unknown change.' using errcode = '42501';
  end if;

  delete from public.fresh_taps t where t.user_id = v_user and t.created_at < now() - interval '1 day';
  insert into public.fresh_taps (challenge_id, user_id, purpose, factor_id, secret_hash)
  values (p_challenge_id, v_user, p_purpose, p_factor_id, extensions.digest(p_secret, 'sha256'));
end;
$$;

revoke execute on function public.start_fresh_tap(uuid, text, text, uuid) from public, anon;
grant execute on function public.start_fresh_tap(uuid, text, text, uuid) to authenticated;

-- Step 4: names the new key a tapped "add_key" fresh tap is for, once. Needs the secret of
-- the browser that made the tap.
create function public.name_new_key(p_challenge_id uuid, p_secret text, p_factor_id uuid, p_credential_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'Sign in again with your second step, then try again.' using errcode = '42501';
  end if;
  if coalesce(p_credential_id, '') = '' or not exists (
    select from auth.mfa_factors f
     where f.id = p_factor_id and f.user_id = v_user and f.factor_type = 'webauthn' and f.status = 'unverified'
  ) then
    raise exception 'Couldn''t find the new key. Start adding it again.' using errcode = '42501';
  end if;

  update public.fresh_taps t
     set factor_id = p_factor_id, credential_id = p_credential_id
   where t.challenge_id = p_challenge_id and t.user_id = v_user and t.purpose = 'add_key'
     and t.secret_hash = extensions.digest(coalesce(p_secret, ''), 'sha256')
     and t.factor_id is null and t.used_at is null and t.tapped_at > now() - interval '5 minutes';
  if not found then
    raise exception 'Your check ran out. Start adding the key again.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.name_new_key(uuid, text, uuid, text) from public, anon;
grant execute on function public.name_new_key(uuid, text, uuid, text) to authenticated;

-- Step 3: Auth writes the answered challenge onto the key's row only after the key's
-- signature checks out ("request" is a tap of an existing key; "create" is a new key).
create function public.record_fresh_tap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.fresh_taps t
     set tapped_at = now()
   where t.challenge_id = (new.last_webauthn_challenge_data -> 'challenge' ->> 'challenge_id')::uuid
     and t.user_id = new.user_id
     and t.tapped_at is null;
  return null;
exception when others then
  -- This runs at every sign-in with a key. A fault here must never stop a sign-in; the
  -- change it was for is refused instead.
  return null;
end;
$$;

revoke execute on function public.record_fresh_tap() from public, anon, authenticated;

create trigger record_fresh_tap after update of last_webauthn_challenge_data on auth.mfa_factors
  for each row
  when (old.status = 'verified' and new.status = 'verified' and new.factor_type = 'webauthn'
    and new.last_webauthn_challenge_data ->> 'type' = 'request'
    and new.last_webauthn_challenge_data is distinct from old.last_webauthn_challenge_data)
  execute function public.record_fresh_tap();

-- Step 3 for an admin with no key yet: Auth marks a code challenge verified only after the
-- authenticator code checks out. A key challenge is deleted instead, so it never comes here.
create function public.record_fresh_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.fresh_taps t
     set tapped_at = now()
   where t.challenge_id = new.id
     and t.tapped_at is null
     and exists (
       select from auth.mfa_factors f
        where f.id = new.factor_id and f.user_id = t.user_id and f.factor_type = 'totp' and f.status = 'verified'
     );
  return null;
exception when others then
  -- This runs at every sign-in with a code. A fault here must never stop a sign-in.
  return null;
end;
$$;

revoke execute on function public.record_fresh_code() from public, anon, authenticated;

create trigger record_fresh_code after update of verified_at on auth.mfa_challenges
  for each row
  when (old.verified_at is null and new.verified_at is not null)
  execute function public.record_fresh_code();

-- Step 5: refuses a change to an admin's sign-in setup without its fresh tap.
create function public.require_fresh_tap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_new_factor uuid;
  v_tap uuid;
begin
  if tg_table_name = 'users' then
    v_user := new.id;
  elsif tg_op = 'DELETE' then
    v_user := old.user_id;
  else
    v_user := new.user_id;
    -- A factor that isn't a usable key yet doesn't count as "a key they already have".
    if tg_op = 'INSERT' or old.status <> 'verified' or (old.factor_type = 'webauthn' and old.web_authn_credential is null) then
      v_new_factor := new.id;
    end if;
  end if;

  if
    -- The account is being deleted: its keys go with it.
    not exists (select from auth.users u where u.id = v_user and u.deleted_at is null)
    -- No open sign-in, so no admin and no thief is asking: it is the secret key. A second-step
    -- reset and a restore end every sign-in first (clear_password_and_sessions). Not for a
    -- password: a thief's request that Auth let in just before the reset would slip through,
    -- and the app never sets a password with the secret key.
    or (tg_table_name <> 'users' and not exists (select from auth.sessions s where s.user_id = v_user))
    -- No second step yet: first set-up.
    or not exists (
      select from auth.mfa_factors f
       where f.user_id = v_user and f.status = 'verified' and f.id is distinct from v_new_factor
    )
  then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_table_name = 'users' then
    -- Auth can't carry a fresh tap with a password. set_own_password() does.
    raise exception 'fresh_tap_needed: a password is set with set_own_password().' using errcode = '42501';
  end if;

  if tg_op <> 'DELETE' and new.factor_type <> 'webauthn' then
    raise exception 'fresh_tap_needed: an account with a second step can''t add an authenticator code.' using errcode = '42501';
  end if;

  select t.challenge_id into v_tap
    from public.fresh_taps t
   where t.user_id = v_user
     and t.used_at is null
     and t.tapped_at > now() - interval '5 minutes'
     and t.purpose = case when tg_op = 'DELETE' then 'remove' else 'add_key' end
     and t.factor_id = case when tg_op = 'DELETE' then old.id else new.id end
     -- Auth stores the new key's id in standard base64; the browser reports base64url.
     and (tg_op = 'DELETE' or new.web_authn_credential is null
       or rtrim(t.credential_id, '=') = rtrim(translate(new.web_authn_credential ->> 'id', '+/', '-_'), '='))
   order by t.tapped_at desc
   limit 1
     for update;
  if not found then
    raise exception 'fresh_tap_needed: tap a security key already on the account, or enter its authenticator code if it has no key, then make the change straight away.' using errcode = '42501';
  end if;

  -- Used once. Auth marks a new key verified, then saves the key itself: the second write uses it.
  if tg_op = 'DELETE' or new.web_authn_credential is not null then
    update public.fresh_taps t set used_at = now() where t.challenge_id = v_tap;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke execute on function public.require_fresh_tap() from public, anon, authenticated;

-- Who is guarded: everyone but trusted SQL. Supabase Auth connects as supabase_auth_admin,
-- for an admin's own sign-in and for the secret key alike, and the database can't tell those
-- apart; the "no open sign-in" rule above lets the secret key's work through. Migrations and
-- our own security definer functions run as postgres. A role nobody thought of is guarded.
-- The setting only adds the guard, so the database tests can stand in for Auth.
create trigger fresh_tap_to_add before insert on auth.mfa_factors
  for each row
  when ((current_user not in ('postgres', 'supabase_admin') or current_setting('app.acting_as_auth', true) = 'on')
    and new.status = 'verified')
  execute function public.require_fresh_tap();
create trigger fresh_tap_to_finish_adding before update on auth.mfa_factors
  for each row
  when ((current_user not in ('postgres', 'supabase_admin') or current_setting('app.acting_as_auth', true) = 'on')
    and ((new.status = 'verified' and old.status <> 'verified')
      or new.web_authn_credential is distinct from old.web_authn_credential))
  execute function public.require_fresh_tap();
create trigger fresh_tap_to_remove before delete on auth.mfa_factors
  for each row
  when ((current_user not in ('postgres', 'supabase_admin') or current_setting('app.acting_as_auth', true) = 'on')
    and old.status = 'verified')
  execute function public.require_fresh_tap();
-- Clearing a password (clear_generated_password, a second-step reset) isn't guarded.
create trigger fresh_tap_for_password before update on auth.users
  for each row
  when ((current_user not in ('postgres', 'supabase_admin') or current_setting('app.acting_as_auth', true) = 'on')
    and new.encrypted_password is distinct from old.encrypted_password
    and coalesce(new.encrypted_password, '') <> '')
  execute function public.require_fresh_tap();

-- An admin's own password (ACC-2). The browser used to ask Auth to save it, and Auth can't
-- carry a fresh tap, so a thief could race the admin's own tap. This takes the secret of the
-- browser that made the tap.
-- Supabase's leaked-password check doesn't see a password saved here. Your account checks the
-- password against the list of leaked passwords first (isLeakedPassword in lib/password.ts).
create function public.set_own_password(p_password text, p_challenge_id uuid default null, p_secret text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_session uuid := nullif((select auth.jwt() ->> 'session_id'), '')::uuid;
  v_old text;
begin
  if v_user is null or coalesce((select auth.jwt() ->> 'aal'), '') <> 'aal2' then
    raise exception 'Sign in again with your second step, then try again.' using errcode = '42501';
  end if;
  -- The same limits as Supabase Auth: minimum_password_length in config.toml, and bcrypt's 72 bytes.
  if length(coalesce(p_password, '')) < 15 then
    raise exception 'Use at least 15 characters.' using errcode = '23514';
  end if;
  if octet_length(p_password) > 72 then
    raise exception 'Use a shorter password: 72 characters at most.' using errcode = '23514';
  end if;

  -- A fresh tap, or a fresh code for an admin with no key yet.
  if exists (select from auth.mfa_factors f where f.user_id = v_user and f.status = 'verified') then
    update public.fresh_taps t
       set used_at = now()
     where t.challenge_id = p_challenge_id and t.user_id = v_user and t.purpose = 'password'
       and t.secret_hash = extensions.digest(coalesce(p_secret, ''), 'sha256')
       and t.used_at is null and t.tapped_at > now() - interval '5 minutes';
    if not found then
      raise exception 'Confirm with your security key or authenticator code to save a password. Try again.' using errcode = '42501';
    end if;
  end if;

  select u.encrypted_password into v_old from auth.users u where u.id = v_user for update;
  if coalesce(v_old, '') <> '' and extensions.crypt(p_password, v_old) = v_old then
    raise exception 'That''s already your password. Choose a new one.' using errcode = '23514';
  end if;

  -- bcrypt at cost 10, as Auth hashes it.
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now()
   where id = v_user;
  -- As Auth does after a password change: end the admin's other sign-ins.
  delete from auth.sessions s where s.user_id = v_user and s.id is distinct from v_session;
end;
$$;

revoke execute on function public.set_own_password(text, uuid, text) from public, anon;
grant execute on function public.set_own_password(text, uuid, text) to authenticated;
