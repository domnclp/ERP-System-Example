-- A second-step reset, and restoring an archived account, leave Google as the only way
-- back in (ACC-9). Until the admin sets up a new second step, one sign-in step is enough
-- to add a key. So the password goes, since a fake sign-in page can capture one, and every
-- open sign-in ends, since one could add a key of its own. Auth's admin API can do neither.
-- An access token already handed out still reads data until it expires (15 minutes, ACC-11),
-- but Auth refuses it for adding a key once its session is gone.
create function public.clear_password_and_sessions(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update auth.users set encrypted_password = null where id = p_user_id;
  -- Refresh tokens go with their session.
  delete from auth.sessions where user_id = p_user_id;
$$;

revoke execute on function public.clear_password_and_sessions(uuid) from public, anon, authenticated;
grant execute on function public.clear_password_and_sessions(uuid) to service_role;
