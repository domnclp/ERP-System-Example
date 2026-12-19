-- An authenticator code can only be checked through the app's server (ACC-2, ADR 0013).
-- Supabase Auth checks a code against a challenge, and anyone past the first step can ask
-- Auth for one directly and guess against it, uncounted. So every challenge for a verified
-- authenticator app starts out expired: Auth refuses an expired challenge before it looks
-- at the code. code_try() counts the try and makes the server's own challenge usable. The
-- server never shows which challenge that is.
-- Security keys are left alone, and so is the first code that sets up an authenticator app.
--
-- It starts working at the first code the app's server checks (the sequence
-- code_checks_through_server, migration sign_in_tries). Until then challenges are left alone,
-- so the app that was live before this change still signs admins in.

create function public.code_challenge_starts_expired()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select is_called from public.code_checks_through_server) and exists (
    select 1 from auth.mfa_factors f
    where f.id = new.factor_id and f.factor_type = 'totp' and f.status = 'verified'
  ) then
    new.created_at := '2000-01-01';
  end if;
  return new;
end;
$$;

revoke execute on function public.code_challenge_starts_expired() from public, anon, authenticated;

create trigger code_challenge_starts_expired
  before insert on auth.mfa_challenges
  for each row execute function public.code_challenge_starts_expired();
