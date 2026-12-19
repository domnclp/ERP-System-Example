-- REC-4: the audit log records a change to an admin's sign-in setup (ACC-2): a security key
-- or authenticator code added or removed, and a password set or changed. The browser makes
-- these changes straight in Supabase Auth, so no Server Action sees them. Triggers on Auth's
-- own tables do: a stolen sign-in can't add a key or set a password without an entry.

alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in (
  'insert', 'update', 'delete', 'two_factor_reset',
  'security_key_added', 'security_key_removed', 'authenticator_code_added', 'authenticator_code_removed',
  'password_set', 'password_changed'
));

-- Auth doesn't tell the database who asked. It makes these changes only for the admin's own
-- sign-in or for the secret key, so the entry names the account's own admin.
create function public.audit_sign_in_setup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_name text;
  v_action text;
  v_key jsonb;
begin
  if tg_table_name = 'users' then
    v_user := new.id;
    v_action := case when coalesce(old.encrypted_password, '') = '' then 'password_set' else 'password_changed' end;
  else
    v_user := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
    -- A second-step reset, or restoring an account, ends every sign-in first
    -- (clear_password_and_sessions), then removes the keys with the secret key. An admin
    -- with no sign-in can't have removed one, and the reset writes its own entry.
    if tg_op = 'DELETE' and not exists (select from auth.sessions s where s.user_id = v_user) then
      return null;
    end if;
    v_action := case when (case when tg_op = 'DELETE' then old.factor_type else new.factor_type end) = 'webauthn'
        then 'security_key' else 'authenticator_code' end
      || case when tg_op = 'DELETE' then '_removed' else '_added' end;
    v_key := jsonb_build_object('name', case when tg_op = 'DELETE' then old.friendly_name else new.friendly_name end);
  end if;

  -- Only admins' accounts. A deleted account's keys go with it, under the delete's own entry:
  -- by then Auth's row for the account is gone or marked deleted.
  select a.display_name into v_name
    from public.admin_accounts a
    join auth.users u on u.id = a.user_id
   where a.user_id = v_user and u.deleted_at is null;
  if not found then
    return null;
  end if;

  insert into public.audit_log (table_name, action, record_id, subject, old, new, actor_id, actor_name, source)
  values (
    'admin_accounts', v_action, v_user::text, v_name,
    case when tg_op = 'DELETE' then v_key end,
    case when tg_op <> 'DELETE' then v_key end,
    v_user, v_name, 'app'
  );
  return null;
end;
$$;

revoke execute on function public.audit_sign_in_setup() from public, anon, authenticated;

-- A key or code counts once Auth has checked it; a half-finished one is never logged.
create trigger audit_second_step_added after update on auth.mfa_factors
  for each row
  when (new.status = 'verified' and old.status is distinct from new.status and new.factor_type in ('webauthn', 'totp'))
  execute function public.audit_sign_in_setup();
create trigger audit_second_step_removed after delete on auth.mfa_factors
  for each row
  when (old.status = 'verified' and old.factor_type in ('webauthn', 'totp'))
  execute function public.audit_sign_in_setup();
-- Clearing a password (clear_generated_password, a second-step reset) isn't logged here.
create trigger audit_password after update on auth.users
  for each row
  when (new.encrypted_password is distinct from old.encrypted_password and coalesce(new.encrypted_password, '') <> '')
  execute function public.audit_sign_in_setup();
