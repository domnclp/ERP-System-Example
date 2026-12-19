-- A limit on wrong passwords and wrong authenticator codes for each account (ACC-2, ADR 0013).
-- Supabase Auth limits tries by IP address only, and its hooks for these two checks need
-- the Team plan. So the app's server counts each try here before it asks Auth to check it
-- (signInWithPassword and checkCode in src/app/(auth)/sign-in-actions.ts).
--
-- The rule, the same for both steps: 4 wrong tries in a row cost nothing. The 5th starts a
-- 1-minute wait, and each wrong try after a wait doubles it: 2, 4, 8, then 15 minutes at
-- most. During a wait nothing is checked, and those tries don't count or lengthen it, so
-- nobody can keep an admin out for longer than the wait itself. A right try clears the
-- count, and so do 24 hours with no try. Google sign-in and security keys never come here.

create table public.sign_in_tries (
  user_id uuid not null references auth.users (id) on delete cascade,
  step text not null check (step in ('password', 'code')),
  wrong_tries integer not null default 0 check (wrong_tries >= 0),
  last_try_at timestamptz,
  wait_until timestamptz,
  primary key (user_id, step)
);

comment on table public.sign_in_tries is
  'Wrong passwords and wrong authenticator codes in a row for each account (ACC-2). Only the functions below read or write it.';

-- RLS on with no policy: no admin reads or writes it. The functions are security definer.
alter table public.sign_in_tries enable row level security;
revoke all on table public.sign_in_tries from public, anon, authenticated, service_role;

-- Counts one try before it is checked, and returns the minutes to wait: 0 means go ahead.
-- The try counts as wrong until sign_in_try_right() clears it, so tries sent at the same
-- moment can't slip past the count.
create function public.sign_in_try(p_user uuid, p_step text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.sign_in_tries;
  v_tries integer;
begin
  -- Make the row, then lock it, so tries sent together are counted one by one.
  insert into public.sign_in_tries (user_id, step) values (p_user, p_step)
  on conflict (user_id, step) do nothing;
  select * into v_row from public.sign_in_tries where user_id = p_user and step = p_step for update;

  if v_row.wait_until > now() then
    return ceil(extract(epoch from v_row.wait_until - now()) / 60);
  end if;

  v_tries := case when v_row.last_try_at < now() - interval '24 hours' then 1 else v_row.wrong_tries + 1 end;
  update public.sign_in_tries
  set wrong_tries = v_tries,
      last_try_at = now(),
      wait_until = case when v_tries > 4
        then now() + least(interval '15 minutes', interval '1 minute' * power(2, least(v_tries - 5, 4)))
      end
  where user_id = p_user and step = p_step;
  return 0;
end;
$$;

-- Only the two functions below call it.
revoke execute on function public.sign_in_try(uuid, text) from public, anon, authenticated, service_role;

-- A right password or code clears the count.
create function public.sign_in_try_right(p_user uuid, p_step text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.sign_in_tries where user_id = p_user and step = p_step;
$$;

revoke execute on function public.sign_in_try_right(uuid, text) from public, anon, authenticated;
grant execute on function public.sign_in_try_right(uuid, text) to service_role;

-- A password try for an email. No row means no account with a password has that email:
-- nothing is counted and the app answers as for a wrong password.
create function public.password_try(p_email text)
returns table (user_id uuid, wait_minutes integer)
language sql
security definer
set search_path = ''
as $$
  select u.id, public.sign_in_try(u.id, 'password')
  from auth.users u
  where u.email = lower(trim(p_email)) and not u.is_sso_user and coalesce(u.encrypted_password, '') <> '';
$$;

revoke execute on function public.password_try(text) from public, anon, authenticated;
grant execute on function public.password_try(text) to service_role;

-- Whether the app's server has checked a code yet. code_try() moves it on every try, and the
-- trigger in migration code_challenges_start_expired does nothing until it has moved. So that
-- trigger can reach the cloud before the app that checks codes on the server: the app before
-- it never calls code_try(), and its codes keep working.
create sequence public.code_checks_through_server;
revoke all on sequence public.code_checks_through_server from public, anon, authenticated, service_role;

-- A code try. p_challenge is the challenge the app's server just asked Auth for, for the
-- account's authenticator app. Returns the minutes to wait; at 0 the try is counted and the
-- challenge is made usable (migration code_challenges_start_expired).
create function public.code_try(p_user uuid, p_challenge uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_wait integer;
begin
  if not exists (
    select 1 from auth.mfa_challenges c join auth.mfa_factors f on f.id = c.factor_id
    where c.id = p_challenge and f.user_id = p_user and f.factor_type = 'totp' and f.status = 'verified'
  ) then
    raise exception 'This isn''t a code check for this account.';
  end if;

  perform nextval('public.code_checks_through_server');
  v_wait := public.sign_in_try(p_user, 'code');
  if v_wait = 0 then
    update auth.mfa_challenges set created_at = now() where id = p_challenge;
  end if;
  return v_wait;
end;
$$;

revoke execute on function public.code_try(uuid, uuid) from public, anon, authenticated;
grant execute on function public.code_try(uuid, uuid) to service_role;
