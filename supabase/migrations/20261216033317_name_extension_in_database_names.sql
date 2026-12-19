-- REC-5: names the database builds (the audit log's subject and labels, the
-- inventory people and itineraries) put the name extension after the last
-- name, as the app's lib/names.ts does. Only the name text changes; each
-- function is otherwise its live definition.

CREATE OR REPLACE FUNCTION public.audit_label(p_value jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    (select first_name || ' ' || last_name || coalesce(' ' || name_extension, '') from public.employees where id = v_id),
    (select name from public.departments where id = v_id),
    (select name from public.job_designations where id = v_id),
    (select name from public.roles where id = v_id),
    (select to_char(period_start, 'FMMonth FMDD, YYYY') || ' to ' || to_char(period_end, 'FMMonth FMDD, YYYY')
       from public.cutoffs where id = v_id));
  return coalesce(to_jsonb(v_name), p_value);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.audit_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    when tg_table_name = 'employees' then (v_row ->> 'first_name') || ' ' || (v_row ->> 'last_name') || coalesce(' ' || (v_row ->> 'name_extension'), '')
    when tg_table_name = 'admin_accounts' then v_row ->> 'display_name'
    when v_row ? 'employee_id' then
      (select first_name || ' ' || last_name || coalesce(' ' || name_extension, '') from public.employees where id = (v_row ->> 'employee_id')::uuid)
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
$function$
;
CREATE OR REPLACE FUNCTION public.inventory_change_names(p jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select p
    || case when p ? 'employee_id' then jsonb_build_object('employee_id',
      (select e.first_name || ' ' || e.last_name || coalesce(' ' || e.name_extension, '') from public.employees e where e.id = (p ->> 'employee_id')::uuid)) else '{}' end
    || case when p ? 'delivered_by' then jsonb_build_object('delivered_by',
      (select e.first_name || ' ' || e.last_name || coalesce(' ' || e.name_extension, '') from public.employees e where e.id = (p ->> 'delivered_by')::uuid)) else '{}' end
    || case when p ? 'supplier_id' then jsonb_build_object('supplier_id',
      (select s.name from public.inventory_suppliers s where s.id = (p ->> 'supplier_id')::uuid)) else '{}' end;
$function$
;
CREATE OR REPLACE FUNCTION public.inventory_employees()
 RETURNS TABLE(id uuid, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select e.id, e.last_name || coalesce(' ' || e.name_extension, '') || ', ' || e.first_name from public.employees e
  where e.archived_at is null and e.status <> 'separated'
    and (public.has_permission('inventory', 'create') or public.has_permission('inventory', 'edit'))
  order by e.last_name, e.first_name;
$function$
;
CREATE OR REPLACE FUNCTION public.inventory_report_lines(p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_job_order text DEFAULT NULL::text)
 RETURNS TABLE(line_id uuid, movement_id uuid, kind inventory_movement_kind, moved_on date, recorded_at timestamp with time zone, item_id uuid, item text, size text, unit text, quantity numeric, supplier text, proof_kind inventory_proof_kind, proof_number text, photo_path text, recorded_by text, employee text, job_order_number text, reason text, cancelled_at timestamp with time zone, cancelled_by text, cancel_reason text, locked boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select l.id, m.id, m.kind, m.moved_on, m.recorded_at, i.id, i.name, i.size, i.unit,
    case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end,
    s.name, coalesce(m.proof_kind, src.proof_kind), coalesce(m.proof_number, src.proof_number), m.photo_path,
    a.display_name, e.first_name || ' ' || e.last_name || coalesce(' ' || e.name_extension, ''), coalesce(m.job_order_number, src.job_order_number), m.reason,
    m.cancelled_at, c.display_name, m.cancel_reason,
    exists (select from public.inventory_movement_lines x
      join public.inventory_counts k on k.item_id = x.item_id and k.state <> 'refused' and k.counted_at > m.recorded_at
      where x.movement_id = m.id)
  from public.inventory_movement_lines l
  join public.inventory_movements m on m.id = l.movement_id
  join public.inventory_items i on i.id = l.item_id
  left join public.inventory_movements src on src.id = m.linked_id
  left join public.inventory_suppliers s on s.id = coalesce(m.supplier_id, src.supplier_id)
  left join public.admin_accounts a on a.user_id = m.recorded_by
  left join public.admin_accounts c on c.user_id = m.cancelled_by
  left join public.employees e on e.id = coalesce(m.employee_id, src.employee_id)
  where public.has_permission('inventory', 'view')
    and (p_from is null or m.moved_on >= p_from)
    and (p_to is null or m.moved_on <= p_to)
    and (p_job_order is null or lower(coalesce(m.job_order_number, src.job_order_number)) = lower(btrim(p_job_order)));
$function$
;
CREATE OR REPLACE FUNCTION public.inventory_stock_card(p_item uuid)
 RETURNS TABLE(line_id uuid, movement_id uuid, kind inventory_movement_kind, moved_on date, recorded_at timestamp with time zone, quantity numeric, line_total numeric, supplier text, proof_kind inventory_proof_kind, proof_number text, photo_path text, recorded_by text, employee text, job_order_number text, reason text, cancelled_at timestamp with time zone, cancelled_by text, cancel_reason text, locked boolean, returned boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select l.id, m.id, m.kind, m.moved_on, m.recorded_at,
    case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end,
    l.line_total, s.name, coalesce(m.proof_kind, src.proof_kind), coalesce(m.proof_number, src.proof_number), m.photo_path,
    a.display_name, e.first_name || ' ' || e.last_name || coalesce(' ' || e.name_extension, ''), coalesce(m.job_order_number, src.job_order_number), m.reason,
    m.cancelled_at, c.display_name, m.cancel_reason,
    exists (select from public.inventory_movement_lines x
      join public.inventory_counts k on k.item_id = x.item_id and k.state <> 'refused' and k.counted_at > m.recorded_at
      where x.movement_id = m.id),
    exists (select from public.inventory_movements r where r.linked_id = m.id and r.cancelled_at is null)
  from public.inventory_movement_lines l
  join public.inventory_movements m on m.id = l.movement_id
  left join public.inventory_movements src on src.id = m.linked_id
  left join public.inventory_suppliers s on s.id = coalesce(m.supplier_id, src.supplier_id)
  left join public.admin_accounts a on a.user_id = m.recorded_by
  left join public.admin_accounts c on c.user_id = m.cancelled_by
  left join public.employees e on e.id = coalesce(m.employee_id, src.employee_id)
  where l.item_id = p_item and public.has_permission('inventory', 'view');
$function$
;
CREATE OR REPLACE FUNCTION public.itinerary_busy()
 RETURNS TABLE(id uuid, itinerary_date date, departure_time time without time zone, vehicle_id uuid, people_ids uuid[], people text[], archived_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select i.id, i.itinerary_date, i.departure_time, i.vehicle_id,
    array(select p.employee_id from public.itinerary_people p
          join public.employees e on e.id = p.employee_id
          where p.itinerary_id = i.id order by e.last_name, e.first_name),
    array(select e.first_name || ' ' || e.last_name || coalesce(' ' || e.name_extension, '') from public.itinerary_people p
          join public.employees e on e.id = p.employee_id
          where p.itinerary_id = i.id order by e.last_name, e.first_name),
    i.archived_at
  from public.itineraries i
  where i.itinerary_date >= (now() at time zone 'Asia/Manila')::date
    and (public.has_permission('itinerary', 'view') or public.has_permission('itinerary', 'create')
         or public.has_permission('itinerary', 'edit'));
$function$
;
CREATE OR REPLACE FUNCTION public.itinerary_choices()
 RETURNS TABLE(kind text, id uuid, name text, detail text, out_of_service boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select * from (
    select 'employee' as kind, e.id, e.last_name || coalesce(' ' || e.name_extension, '') || ', ' || e.first_name as name, null::text as detail, false as out_of_service
    from public.employees e
    where e.archived_at is null and e.status <> 'separated'
    union all
    select 'vehicle', m.id, m.name, m.identifier, m.out_of_service
    from public.maintenance_equipment m
    where m.archived_at is null and public.maintenance_is_vehicle(m.category)
  ) c
  where public.has_permission('itinerary', 'create') or public.has_permission('itinerary', 'edit')
  order by 1, 3;
$function$
;
CREATE OR REPLACE FUNCTION public.itinerary_list()
 RETURNS TABLE(id uuid, itinerary_date date, departure_time time without time zone, vehicle text, people text[], stops integer, archived_at timestamp with time zone, vehicle_id uuid, employee_ids uuid[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select i.id, i.itinerary_date, i.departure_time, v.name,
    array(select e.first_name || ' ' || e.last_name || coalesce(' ' || e.name_extension, '') from public.itinerary_people p
          join public.employees e on e.id = p.employee_id
          where p.itinerary_id = i.id order by e.last_name, e.first_name, e.id),
    (select count(*)::integer from public.itinerary_stops s where s.itinerary_id = i.id),
    i.archived_at,
    i.vehicle_id,
    array(select p.employee_id from public.itinerary_people p
          join public.employees e on e.id = p.employee_id
          where p.itinerary_id = i.id order by e.last_name, e.first_name, e.id)
  from public.itineraries i
  left join public.maintenance_equipment v on v.id = i.vehicle_id
  where public.has_permission('itinerary', 'view');
$function$
;
