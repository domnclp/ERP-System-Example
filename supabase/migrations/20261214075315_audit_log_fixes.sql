-- REC-4 fixes to the audit log:
-- 1. Auth's delete of an unused account cascades to its extra permissions and
--    theme. Those deletes are logged under the admin who asked, by the account's name.
-- 2. `delete_requested_by` names the actor of a delete only, and only the Super
--    Admin sets it, to themselves.
-- 3. Audit View reads the log (the Super Admin has it), like every other module.
-- 4. A record keyed by its account or employee keeps that id as its record id.

-- Kept for the rest of the transaction, so the cascaded rows can name the account
-- once its row is gone.
create function public.audit_account_deleted()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform set_config('audit.deleted_account',
    jsonb_build_object('user_id', old.user_id, 'by', old.delete_requested_by, 'name', old.display_name)::text, true);
  return old;
end;
$$;

create trigger admin_accounts_audit_deleted before delete on public.admin_accounts
  for each row execute function public.audit_account_deleted();

create function public.guard_delete_requested_by()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was uuid;
begin
  if tg_op = 'UPDATE' then
    was := old.delete_requested_by;
  end if;
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated'
     and new.delete_requested_by is not null
     and new.delete_requested_by is distinct from was
     and (new.delete_requested_by <> auth.uid() or not public.is_super_admin()) then
    raise exception 'Only the Super Admin deletes accounts.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger admin_accounts_delete_requested_by before insert or update on public.admin_accounts
  for each row execute function public.guard_delete_requested_by();

create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Columns that say nothing on their own: the entry already has who and when.
  v_skip constant text[] := array['id', 'created_at', 'updated_at', 'created_by', 'delete_requested_by'];
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
  v_record jsonb;
  v_role text := coalesce(auth.jwt() ->> 'role', '');
  v_actor uuid;
  v_account jsonb;
  v_subject text;
  v_before numeric;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  v_row := coalesce(v_new, v_old);
  v_record := v_row;

  -- A row of an account: its extra permissions or theme. Auth's delete may have removed the account already.
  if v_row ? 'user_id' and tg_table_name <> 'admin_accounts' then
    v_account := coalesce(
      (select jsonb_build_object('user_id', user_id, 'by', delete_requested_by, 'name', display_name)
         from public.admin_accounts where user_id = (v_row ->> 'user_id')::uuid),
      nullif(current_setting('audit.deleted_account', true), '')::jsonb);
    if v_account ->> 'user_id' is distinct from v_row ->> 'user_id' then
      v_account := null;
    end if;
  end if;

  -- Auth deletes an account's row with no signed-in user; the app names the admin first.
  v_actor := coalesce(
    auth.uid(),
    case when tg_op = 'DELETE' then coalesce((v_old ->> 'delete_requested_by')::uuid, (v_account ->> 'by')::uuid) end);

  v_subject := case
    when tg_table_name = 'employees' then (v_row ->> 'first_name') || ' ' || (v_row ->> 'last_name')
    when tg_table_name = 'admin_accounts' then v_row ->> 'display_name'
    when v_row ? 'employee_id' then
      (select first_name || ' ' || last_name from public.employees where id = (v_row ->> 'employee_id')::uuid)
    when v_row ? 'role_id' then (select name from public.roles where id = (v_row ->> 'role_id')::uuid)
    when v_row ? 'user_id' then v_account ->> 'name'
    when v_row ? 'period_start' then public.audit_label(v_row -> 'id') #>> '{}'
    else coalesce(v_row ->> 'name', v_row ->> 'registered_name', v_row ->> 'effective_date', v_row ->> 'itinerary_date')
  end;

  if tg_op = 'UPDATE' then
    select jsonb_object_agg(c.key, public.audit_label(v_old -> c.key)), jsonb_object_agg(c.key, public.audit_label(c.value))
      into v_old, v_new
      from jsonb_each(v_new) c
     where c.value is distinct from v_old -> c.key and c.key <> all (v_skip);
    if v_new is null then
      return null;
    end if;
  else
    select jsonb_object_agg(c.key, public.audit_label(c.value)) into v_row
      from jsonb_each(v_row) c
     where c.value <> 'null' and c.key <> all (v_skip);
    if tg_op = 'INSERT' then
      v_new := v_row;
    else
      v_old := v_row;
    end if;
  end if;

  -- A new rate is a new row, so the rate before it is looked up.
  if tg_table_name = 'employee_rates' and tg_op = 'INSERT' then
    select daily_rate into v_before from public.employee_rates
     where employee_id = new.employee_id and effective_date < new.effective_date and archived_at is null
     order by effective_date desc limit 1;
    if v_before is not null then
      v_old := jsonb_build_object('daily_rate', v_before);
    end if;
  end if;

  insert into public.audit_log (table_name, action, record_id, subject, old, new, actor_id, actor_name, source)
  values (
    tg_table_name,
    lower(tg_op),
    coalesce(v_record ->> 'id', v_record ->> 'user_id', v_record ->> 'employee_id'),
    v_subject,
    v_old,
    v_new,
    v_actor,
    (select display_name from public.admin_accounts where user_id = v_actor),
    case
      when v_role = 'authenticated' then 'app'
      when v_role = 'service_role' or auth.uid() is null and v_actor is not null then 'server'
      else 'database'
    end
  );
  return null;
end;
$$;

revoke execute on function public.audit_account_deleted(), public.guard_delete_requested_by()
  from public, anon, authenticated;

alter policy "the Super Admin reads" on public.audit_log rename to "view with audit.view";
alter policy "view with audit.view" on public.audit_log
  using ((select public.has_permission('audit', 'view')));
