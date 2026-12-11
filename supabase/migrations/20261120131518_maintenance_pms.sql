-- MAINT-13 to MAINT-18: grouped categories, fuel type, odometer readings, next-due mileage and the passenger car PMS checklist.

drop function public.maintenance_save_equipment(uuid, boolean, text, public.equipment_category, text, text, text, date, text, boolean);
drop function public.maintenance_save_service(uuid, uuid, boolean, public.maintenance_work, date, text, text, numeric, date, boolean, uuid[]);
drop function public.maintenance_list();

-- MAINT-13. Postgres can't drop an enum value, so the type is rebuilt. Vehicle units become passenger cars.
alter type public.equipment_category rename to equipment_category_old;
create type public.equipment_category as enum (
  'Passenger car', 'Motorcycle', 'Utility vehicle', 'Computer', 'Printer', 'Air conditioner', 'Generator set', 'Welding machine'
);
alter table public.maintenance_equipment alter column category type public.equipment_category
  using (case when category::text = 'Vehicle' then 'Passenger car' else category::text end)::public.equipment_category;
drop type public.equipment_category_old;

create function public.maintenance_is_vehicle(p_category public.equipment_category)
returns boolean language sql immutable set search_path = '' as $$
  select p_category in ('Passenger car', 'Motorcycle', 'Utility vehicle');
$$;

-- MAINT-14 and MAINT-15. Readings are whole kilometres.
create type public.fuel_type as enum ('Gasoline', 'Diesel');
alter table public.maintenance_equipment
  add column fuel_type public.fuel_type,
  add column start_km integer check (start_km between 0 and 9999999),
  add column next_due_km integer check (next_due_km between 0 and 9999999),
  add constraint maintenance_equipment_vehicle_fields check (
    public.maintenance_is_vehicle(category) or (fuel_type is null and start_km is null and next_due_km is null)
  );
alter table public.maintenance_service
  add column odometer_km integer check (odometer_km between 0 and 9999999),
  add column pms_km integer check (pms_km between 5000 and 9999999 and pms_km % 5000 = 0);

-- MAINT-16 and MAINT-17. One row per task, saved as it was on the day.
create type public.checklist_mark as enum ('Done', 'Not done', 'Found a problem', 'Not applicable');
create table public.maintenance_checklist (
  service_id uuid not null references public.maintenance_service(id),
  position smallint not null check (position between 1 and 50),
  task text not null check (char_length(btrim(task)) between 1 and 120),
  action text not null check (action in ('Check', 'Replace', 'Rotate', 'Drain')),
  mark public.checklist_mark not null,
  problem_id uuid references public.maintenance_problems(id),
  primary key (service_id, position)
);
create index maintenance_checklist_problem on public.maintenance_checklist(problem_id) where problem_id is not null;
alter table public.maintenance_checklist enable row level security;
revoke all on public.maintenance_checklist from public, anon, authenticated;
grant select on public.maintenance_checklist to authenticated;
create policy maintenance_checklist_view on public.maintenance_checklist for select to authenticated
  using ((select public.has_permission('maintenance', 'view')));

-- MAINT-17. A correction changes the mark only; a linked problem stays linked.
create function public.maintenance_checklist_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.service_id <> old.service_id or new.position <> old.position or new.task <> old.task or new.action <> old.action
     or (old.problem_id is not null and new.problem_id is distinct from old.problem_id) then
    raise exception using errcode = '23514', message = 'A logged checklist keeps its tasks. Only the marks can be corrected.';
  end if;
  return new;
end;
$$;
create trigger maintenance_checklist_guard before update on public.maintenance_checklist
  for each row execute function public.maintenance_checklist_guard();

-- MAINT-3, MAINT-4, MAINT-5, MAINT-12, MAINT-14, MAINT-15.
create function public.maintenance_save_equipment(
  p_id uuid, p_create boolean, p_name text, p_category public.equipment_category,
  p_model text, p_identifier text, p_location text, p_due date, p_photo text, p_change_photo boolean,
  p_fuel public.fuel_type, p_start_km integer, p_next_km integer
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.maintenance_require(case when p_create then 'create' else 'edit' end::public.app_action);
  if p_photo is not null then
    perform public.maintenance_check_file(p_photo, 'photos');
  end if;
  if p_create then
    insert into public.maintenance_equipment (id, name, category, model, identifier, location, next_due, photo_path, fuel_type, start_km, next_due_km)
    values (p_id, p_name, p_category, p_model, p_identifier, p_location, p_due, p_photo, p_fuel, p_start_km, p_next_km)
    on conflict (id) do nothing;
  else
    perform public.maintenance_lock_active(p_id);
    update public.maintenance_equipment
    set name = p_name, category = p_category, model = p_model, identifier = p_identifier, location = p_location,
        photo_path = case when p_change_photo then p_photo else photo_path end,
        fuel_type = p_fuel, next_due_km = p_next_km,
        start_km = case when public.maintenance_is_vehicle(p_category) then start_km end
    where id = p_id;
  end if;
end;
$$;

-- MAINT-5 to MAINT-7, MAINT-14 to MAINT-17. The whole entry rolls back if any part fails.
-- p_checklist: [{position, task, action, mark, problem}], where problem is the description for Found a problem.
create function public.maintenance_save_service(
  p_equipment uuid, p_id uuid, p_create boolean, p_work public.maintenance_work, p_date date,
  p_description text, p_shop text, p_cost numeric, p_due date, p_change_due boolean, p_fixed uuid[],
  p_km integer, p_next_km integer, p_pms_km integer, p_fuel public.fuel_type, p_checklist jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  changed integer;
  unit public.maintenance_equipment;
  work public.maintenance_work;
  pms boolean;
begin
  perform public.maintenance_require('edit');
  perform public.maintenance_lock_active(p_equipment);
  select * into unit from public.maintenance_equipment where id = p_equipment;
  if p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Enter a completion date on or before today.';
  end if;
  work := case when p_create then p_work else (select s.work from public.maintenance_service s where s.id = p_id and s.equipment_id = p_equipment) end;
  if p_km is not null and not public.maintenance_is_vehicle(unit.category) then
    raise exception using errcode = '23514', message = 'Odometer readings are for vehicles only.';
  end if;
  if p_km is null and work = 'Scheduled maintenance' and public.maintenance_is_vehicle(unit.category) then
    raise exception using errcode = '23514', message = 'Enter the odometer reading.';
  end if;
  if not p_create then
    update public.maintenance_service set completed_on = p_date, description = p_description, shop = p_shop, cost = p_cost, odometer_km = p_km
      where id = p_id and equipment_id = p_equipment;
    if not found then
      raise exception using errcode = '23514', message = 'This service entry is unavailable. Refresh the page.';
    end if;
    return;
  end if;

  pms := p_work = 'Scheduled maintenance' and unit.category = 'Passenger car';
  if pms <> (p_pms_km is not null) or pms <> (coalesce(jsonb_array_length(p_checklist), 0) > 0) then
    raise exception using errcode = '23514', message = 'A PMS checklist is for scheduled maintenance on a passenger car. Choose the PMS mileage.';
  end if;
  if pms then
    if coalesce(unit.fuel_type, p_fuel) is null or unit.fuel_type <> p_fuel then
      raise exception using errcode = '23514', message = 'The fuel type has changed. Refresh the page and try again.';
    end if;
    update public.maintenance_equipment set fuel_type = p_fuel where id = p_equipment and fuel_type is null;
  end if;

  insert into public.maintenance_service (id, equipment_id, work, completed_on, description, shop, cost, odometer_km, pms_km)
    values (p_id, p_equipment, p_work, p_date, p_description, p_shop, p_cost, p_km, p_pms_km) on conflict (id) do nothing;
  if not found then return; end if;

  if pms then
    perform public.maintenance_save_marks(p_equipment, p_id, p_checklist, true);
  end if;
  if p_work = 'Repair' then
    update public.maintenance_problems set service_id = p_id
      where equipment_id = p_equipment and id = any(p_fixed) and service_id is null and close_reason is null;
    get diagnostics changed = row_count;
    if changed <> coalesce(cardinality(p_fixed), 0) then
      raise exception using errcode = '23514', message = 'A selected report is already closed or belongs to other equipment. Refresh the page and select the reports again.';
    end if;
  elsif p_change_due then
    update public.maintenance_equipment set next_due = p_due, next_due_km = p_next_km where id = p_equipment;
  end if;
end;
$$;

-- MAINT-17. Writes checklist marks; Found a problem opens one reported problem per task, once.
create function public.maintenance_save_marks(p_equipment uuid, p_service uuid, p_marks jsonb, p_create boolean)
returns void language plpgsql set search_path = '' as $$
declare
  m record;
  problem uuid;
begin
  for m in select * from jsonb_to_recordset(p_marks) as item(position smallint, task text, action text, mark public.checklist_mark, problem text) loop
    problem := null;
    if m.mark = 'Found a problem' and (p_create or not exists (
      select from public.maintenance_checklist where service_id = p_service and position = m.position and problem_id is not null
    )) then
      if char_length(btrim(coalesce(m.problem, ''))) not between 1 and 2000 then
        raise exception using errcode = '23514', message = 'Describe each problem found.';
      end if;
      problem := gen_random_uuid();
      insert into public.maintenance_problems (id, equipment_id, description) values (problem, p_equipment, btrim(m.problem));
    end if;
    if p_create then
      insert into public.maintenance_checklist (service_id, position, task, action, mark, problem_id)
        values (p_service, m.position, m.task, m.action, m.mark, problem);
    else
      update public.maintenance_checklist set mark = m.mark, problem_id = coalesce(problem_id, problem)
        where service_id = p_service and position = m.position;
      if not found then
        raise exception using errcode = '23514', message = 'This checklist has changed. Refresh the page and try again.';
      end if;
    end if;
  end loop;
end;
$$;

create function public.maintenance_correct_checklist(p_equipment uuid, p_service uuid, p_marks jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.maintenance_require('edit');
  perform public.maintenance_lock_active(p_equipment);
  if not exists (select from public.maintenance_service where id = p_service and equipment_id = p_equipment and pms_km is not null) then
    raise exception using errcode = '23514', message = 'This PMS entry is unavailable. Refresh the page.';
  end if;
  perform public.maintenance_save_marks(p_equipment, p_service, p_marks, false);
end;
$$;

-- MAINT-2, MAINT-9, MAINT-14, MAINT-15. Odometers only go up, so the highest reading is the latest.
create function public.maintenance_list()
returns table (
  id uuid, name text, category public.equipment_category, model text, identifier text, location text,
  next_due date, photo_path text, out_of_service boolean, archived_at timestamptz, needs_repair boolean, last_repair date,
  fuel_type public.fuel_type, next_due_km integer, latest_km integer, last_pms_km integer
)
language sql stable set search_path = '' as $$
  select e.id, e.name, e.category, e.model, e.identifier, e.location, e.next_due, e.photo_path,
         e.out_of_service, e.archived_at,
         exists (select from public.maintenance_problems p where p.equipment_id = e.id and p.service_id is null and p.close_reason is null),
         (select max(s.completed_on) from public.maintenance_service s where s.equipment_id = e.id and s.work = 'Repair'),
         e.fuel_type, e.next_due_km,
         greatest(e.start_km, (select max(s.odometer_km) from public.maintenance_service s where s.equipment_id = e.id)),
         (select max(s.pms_km) from public.maintenance_service s where s.equipment_id = e.id)
  from public.maintenance_equipment e;
$$;

revoke execute on function public.maintenance_save_marks, public.maintenance_checklist_guard from public, anon, authenticated;
revoke execute on function public.maintenance_save_equipment, public.maintenance_save_service,
  public.maintenance_correct_checklist, public.maintenance_list from public, anon;
grant execute on function public.maintenance_save_equipment, public.maintenance_save_service,
  public.maintenance_correct_checklist, public.maintenance_list to authenticated;
