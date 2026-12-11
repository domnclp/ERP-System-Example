-- The Itinerary module (ITIN-1 to ITIN-6, ACC-5, ACC-7): itineraries, their people and their stops.
-- Writes go through itinerary_save only; delete is revoked (ADR 0003).

-- Itinerary has View, Create, Edit, Archive and Export, and no Approve.
alter table public.role_permissions add constraint role_permissions_no_itinerary_approve
  check (not (module = 'itinerary' and action = 'approve'));
alter table public.permission_grants add constraint permission_grants_no_itinerary_approve
  check (not (module = 'itinerary' and action = 'approve'));

-- The Logistics Head and Logistics Assistant get the full module (ACC-7).
insert into public.role_permissions (role_id, module, action)
select r.id, 'itinerary', a.action
from public.roles r
cross join (values ('view'::public.app_action), ('create'), ('edit'), ('delete'), ('export')) a(action)
where r.id in ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004')
on conflict do nothing;

create table public.itineraries (
  id uuid primary key,
  itinerary_date date not null,
  vehicle_id uuid references public.maintenance_equipment(id),
  departure_time time,
  prepared_by uuid not null references public.admin_accounts(user_id),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index itineraries_date on public.itineraries(itinerary_date desc);

create table public.itinerary_people (
  itinerary_id uuid not null references public.itineraries(id),
  employee_id uuid not null references public.employees(id),
  primary key (itinerary_id, employee_id)
);
create index itinerary_people_employee on public.itinerary_people(employee_id);

-- ITIN-3. Positions 1 to 10, one stop each, so an itinerary holds at most 10 stops.
-- A contact number is stored as digits only: 09 and 9 more digits.
create table public.itinerary_stops (
  itinerary_id uuid not null references public.itineraries(id),
  position smallint not null constraint itinerary_stops_at_most_10 check (position between 1 and 10),
  stop_time time,
  purpose text not null check (char_length(btrim(purpose)) between 1 and 1000),
  contact_person text not null check (char_length(btrim(contact_person)) between 1 and 120),
  contact_number text not null constraint itinerary_stops_mobile_number check (contact_number ~ '^09[0-9]{9}$'),
  instructions text check (char_length(btrim(instructions)) between 1 and 500),
  primary key (itinerary_id, position)
);

alter table public.itineraries enable row level security;
alter table public.itinerary_people enable row level security;
alter table public.itinerary_stops enable row level security;
revoke all on public.itineraries, public.itinerary_people, public.itinerary_stops from public, anon, authenticated;
grant select on public.itineraries, public.itinerary_people, public.itinerary_stops to authenticated;

create policy itineraries_view on public.itineraries for select to authenticated
  using ((select public.has_permission('itinerary', 'view')));
create policy itinerary_people_view on public.itinerary_people for select to authenticated
  using ((select public.has_permission('itinerary', 'view')));
create policy itinerary_stops_view on public.itinerary_stops for select to authenticated
  using ((select public.has_permission('itinerary', 'view')));

-- ITIN-2. Guards that hold whoever writes: a date from today in Manila, and an active vehicle.
create function public.itinerary_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.itinerary_date <> old.itinerary_date)
     and new.itinerary_date < (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Pick today or a later date.';
  end if;
  if new.vehicle_id is not null and (tg_op = 'INSERT' or new.vehicle_id is distinct from old.vehicle_id)
     and not exists (select from public.maintenance_equipment e
       where e.id = new.vehicle_id and e.archived_at is null and public.maintenance_is_vehicle(e.category)) then
    raise exception using errcode = '23514', message = 'Pick a vehicle from Maintenance.';
  end if;
  return new;
end;
$$;
create trigger itinerary_guard before insert or update on public.itineraries
  for each row execute function public.itinerary_guard();

-- ITIN-2. Only employees who haven't separated go on an itinerary.
create function public.itinerary_people_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (select from public.employees e
    where e.id = new.employee_id and e.archived_at is null and e.status <> 'separated') then
    raise exception using errcode = '23514', message = 'A separated employee can''t go on an itinerary. Pick another employee.';
  end if;
  return new;
end;
$$;
create trigger itinerary_people_guard before insert or update on public.itinerary_people
  for each row execute function public.itinerary_people_guard();

-- ITIN-2 to ITIN-4. Writes an itinerary, its people and its stops together. A new id creates
-- (Itinerary Create) and records the admin who prepared it; a saved id replaces its people
-- and stops (Itinerary Edit). p_stops is a list of {time, purpose, contact_person, contact_number,
-- instructions} in stop order.
create function public.itinerary_save(
  p_id uuid, p_date date, p_vehicle uuid, p_departure time, p_people uuid[], p_stops jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  creating boolean;
begin
  perform 1 from public.itineraries where id = p_id for update;
  creating := not found;
  if not public.has_permission('itinerary', 'view')
     or not public.has_permission('itinerary', case when creating then 'create' else 'edit' end::public.app_action) then
    raise exception using errcode = '42501', message = 'You don''t have permission to make this Itinerary change.';
  end if;
  if coalesce(cardinality(p_people), 0) = 0 then
    raise exception using errcode = '23514', message = 'Pick at least one employee.';
  end if;
  if jsonb_typeof(p_stops) is distinct from 'array' or jsonb_array_length(p_stops) = 0 then
    raise exception using errcode = '23514', message = 'Add at least one stop.';
  end if;
  if jsonb_array_length(p_stops) > 10 then
    raise exception using errcode = '23514', message = 'An itinerary holds at most 10 stops. Make a second itinerary.';
  end if;
  if exists (select from jsonb_array_elements(p_stops) s where coalesce(s ->> 'contact_number', '') !~ '^09[0-9]{9}$') then
    raise exception using errcode = '23514', message = 'Enter a mobile number like 0917 123 4567.';
  end if;

  if creating then
    insert into public.itineraries (id, itinerary_date, vehicle_id, departure_time, prepared_by)
      values (p_id, p_date, p_vehicle, p_departure, auth.uid());
  else
    update public.itineraries set itinerary_date = p_date, vehicle_id = p_vehicle, departure_time = p_departure
      where id = p_id;
    delete from public.itinerary_people where itinerary_id = p_id;
    delete from public.itinerary_stops where itinerary_id = p_id;
  end if;

  insert into public.itinerary_people (itinerary_id, employee_id)
    select distinct p_id, e from unnest(p_people) e;
  insert into public.itinerary_stops (itinerary_id, position, stop_time, purpose, contact_person, contact_number, instructions)
    select p_id, s.n, (s.v ->> 'time')::time, s.v ->> 'purpose', s.v ->> 'contact_person', s.v ->> 'contact_number',
           nullif(btrim(s.v ->> 'instructions'), '')
    from jsonb_array_elements(p_stops) with ordinality s(v, n);
end;
$$;

-- ITIN-5. The list with the names of the people and the vehicle, read with Itinerary View
-- alone, as Payroll View reads employees (ACC-7).
create function public.itinerary_list()
returns table (
  id uuid, itinerary_date date, departure_time time, vehicle text, people text[], stops integer, archived_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select i.id, i.itinerary_date, i.departure_time, v.name,
    array(select e.first_name || ' ' || e.last_name from public.itinerary_people p
          join public.employees e on e.id = p.employee_id
          where p.itinerary_id = i.id order by e.last_name, e.first_name),
    (select count(*)::integer from public.itinerary_stops s where s.itinerary_id = i.id),
    i.archived_at
  from public.itineraries i
  left join public.maintenance_equipment v on v.id = i.vehicle_id
  where public.has_permission('itinerary', 'view');
$$;

-- ITIN-2. Who and what can go on an itinerary, for Itinerary Create or Edit without
-- Employees or Maintenance View: employees who haven't separated, and active vehicles.
create function public.itinerary_choices()
returns table (kind text, id uuid, name text, detail text, out_of_service boolean)
language sql stable security definer set search_path = '' as $$
  select * from (
    select 'employee' as kind, e.id, e.last_name || ', ' || e.first_name as name, null::text as detail, false as out_of_service
    from public.employees e
    where e.archived_at is null and e.status <> 'separated'
    union all
    select 'vehicle', m.id, m.name, m.identifier, m.out_of_service
    from public.maintenance_equipment m
    where m.archived_at is null and public.maintenance_is_vehicle(m.category)
  ) c
  where public.has_permission('itinerary', 'create') or public.has_permission('itinerary', 'edit')
  order by 1, 3;
$$;

revoke execute on function public.itinerary_guard, public.itinerary_people_guard from public, anon, authenticated;
revoke execute on function public.itinerary_save, public.itinerary_list, public.itinerary_choices from public, anon;
grant execute on function public.itinerary_save, public.itinerary_list, public.itinerary_choices to authenticated;
