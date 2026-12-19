-- REC-4: the audit log records who changed what and when, with the old and new
-- values. Triggers fill it, so a change is logged whoever makes it. Nobody can
-- edit or delete an entry, and only the Super Admin reads it. Nothing deletes
-- entries after the 10 years they're kept.

create table public.audit_log (
  id bigint generated always as identity primary key,
  happened_at timestamptz not null default now(),
  table_name text not null,
  action text not null check (action in ('insert', 'update', 'delete', 'two_factor_reset')),
  record_id text,
  -- The record's name when it changed (a person, role, holiday…).
  subject text,
  -- An update keeps only the columns that changed.
  old jsonb,
  new jsonb,
  -- No foreign key: a deleted account keeps its entries and its name.
  actor_id uuid,
  actor_name text,
  -- app: a signed-in admin. server: the secret key. database: a migration, script or scheduled job.
  source text not null check (source in ('app', 'server', 'database'))
);

create index audit_log_happened on public.audit_log (happened_at);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated, service_role;
revoke all on sequence public.audit_log_id_seq from anon, authenticated, service_role;
grant select on public.audit_log to authenticated;

create policy "the Super Admin reads" on public.audit_log for select to authenticated
  using ((select public.is_super_admin()));

-- Refused even for the owner and the secret key.
create function public.audit_log_locked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'The audit log can''t be changed.' using errcode = '42501';
end;
$$;

create trigger audit_log_no_change before update or delete on public.audit_log
  for each row execute function public.audit_log_locked();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.audit_log_locked();

-- An id that names a person, department, designation, role or cutoff is logged by that name.
create function public.audit_label(p_value jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_name text;
begin
  if jsonb_typeof(p_value) <> 'string'
     or p_value #>> '{}' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return p_value;
  end if;
  v_id := (p_value #>> '{}')::uuid;
  v_name := coalesce(
    (select display_name from public.admin_accounts where user_id = v_id),
    (select first_name || ' ' || last_name from public.employees where id = v_id),
    (select name from public.departments where id = v_id),
    (select name from public.job_designations where id = v_id),
    (select name from public.roles where id = v_id),
    (select to_char(period_start, 'FMMonth FMDD, YYYY') || ' to ' || to_char(period_end, 'FMMonth FMDD, YYYY')
       from public.cutoffs where id = v_id));
  return coalesce(to_jsonb(v_name), p_value);
end;
$$;

create function public.audit_row()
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
  v_role text := coalesce(auth.jwt() ->> 'role', '');
  v_actor uuid;
  v_subject text;
  v_before numeric;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  v_row := coalesce(v_new, v_old);
  -- Auth deletes an account's row with no signed-in user; the app names the admin first.
  v_actor := coalesce(auth.uid(), (v_old ->> 'delete_requested_by')::uuid);

  v_subject := case
    when tg_table_name = 'employees' then (v_row ->> 'first_name') || ' ' || (v_row ->> 'last_name')
    when tg_table_name = 'admin_accounts' then v_row ->> 'display_name'
    when v_row ? 'employee_id' then
      (select first_name || ' ' || last_name from public.employees where id = (v_row ->> 'employee_id')::uuid)
    when v_row ? 'role_id' then (select name from public.roles where id = (v_row ->> 'role_id')::uuid)
    when v_row ? 'user_id' then (select display_name from public.admin_accounts where user_id = (v_row ->> 'user_id')::uuid)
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
    case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> 'id',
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

-- 2FA lives in Auth, where no trigger of ours runs; the reset action records it (REC-4).
create function public.audit_two_factor_reset(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only the Super Admin can reset 2FA.' using errcode = '42501';
  end if;
  insert into public.audit_log (table_name, action, record_id, subject, actor_id, actor_name, source)
  values (
    'admin_accounts', 'two_factor_reset', p_user::text,
    (select display_name from public.admin_accounts where user_id = p_user),
    auth.uid(),
    (select display_name from public.admin_accounts where user_id = auth.uid()),
    'server'
  );
end;
$$;

revoke execute on function public.audit_log_locked(), public.audit_row(), public.audit_label(jsonb)
  from public, anon, authenticated;
revoke execute on function public.audit_two_factor_reset(uuid) from public, anon;
grant execute on function public.audit_two_factor_reset(uuid) to authenticated;

-- Set before Auth deletes an unused account, so the log can name who did it.
alter table public.admin_accounts add column delete_requested_by uuid;

-- Every change to these; only deletes elsewhere. itinerary_save rewrites an
-- itinerary's people and stops on each edit, so their deletes aren't logged.
-- audit_log.test.sql fails when a new table has no trigger.
do $$
declare
  v_logged constant text[] := array[
    'employees', 'employee_private', 'employee_personal_details', 'deliveries', 'maternity_leave_periods',
    'confidential_leave_extensions', 'employee_rates', 'leave_entitlements', 'previous_employer_pay',
    'government_loans', 'adjustments', 'cash_advances', 'thirteenth_month_payments',
    'roles', 'role_permissions', 'permission_grants', 'admin_accounts', 'employer', 'cutoffs',
    'minimum_wages', 'contribution_tables', 'withholding_tables', 'holidays', 'payroll_settings'
  ];
  v_table text;
begin
  foreach v_table in array v_logged loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()',
      v_table || '_audit', v_table);
  end loop;
  for v_table in
    select tablename from pg_tables
    where schemaname = 'public'
      and tablename <> all (v_logged || array['audit_log', 'itinerary_people', 'itinerary_stops'])
  loop
    execute format(
      'create trigger %I after delete on public.%I for each row execute function public.audit_row()',
      v_table || '_audit', v_table);
  end loop;
end;
$$;
