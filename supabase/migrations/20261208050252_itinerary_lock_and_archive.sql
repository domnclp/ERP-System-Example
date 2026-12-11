-- ITIN-5, ITIN-6: an itinerary is locked once its date has passed (Manila), archiving and restoring
-- still work, and the save refuses an archived itinerary. The list also returns the ids the
-- employee filter and the edit form need.

-- ITIN-6. Once the date has passed, nothing on the itinerary changes except archived_at.
-- The date check comes first so a past itinerary can't be moved to a new date either.
create or replace function public.itinerary_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.itinerary_date < (now() at time zone 'Asia/Manila')::date
     and (to_jsonb(new) - 'archived_at') is distinct from (to_jsonb(old) - 'archived_at') then
    raise exception using errcode = '23514', message = 'This itinerary''s date has passed. It can''t be changed.';
  end if;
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

-- ITIN-6. The people and stops of an itinerary whose date has passed can't be added, changed or removed.
create function public.itinerary_children_lock()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select from public.itineraries i
    where i.id = case when tg_op = 'DELETE' then old.itinerary_id else new.itinerary_id end
      and i.itinerary_date < (now() at time zone 'Asia/Manila')::date) then
    raise exception using errcode = '23514', message = 'This itinerary''s date has passed. It can''t be changed.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger itinerary_people_lock before insert or update or delete on public.itinerary_people
  for each row execute function public.itinerary_children_lock();
create trigger itinerary_stops_lock before insert or update or delete on public.itinerary_stops
  for each row execute function public.itinerary_children_lock();

-- ITIN-6. The save as before, and it refuses an archived itinerary or one whose date has passed
-- with a sentence, before it touches a row.
create or replace function public.itinerary_save(
  p_id uuid, p_date date, p_vehicle uuid, p_departure time, p_people uuid[], p_stops jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  saved public.itineraries;
  creating boolean;
begin
  select * into saved from public.itineraries where id = p_id for update;
  creating := not found;
  if not public.has_permission('itinerary', 'view')
     or not public.has_permission('itinerary', case when creating then 'create' else 'edit' end::public.app_action) then
    raise exception using errcode = '42501', message = 'You don''t have permission to make this Itinerary change.';
  end if;
  if not creating then
    if saved.archived_at is not null then
      raise exception using errcode = '23514', message = 'This itinerary is archived. Restore it to change it.';
    end if;
    if saved.itinerary_date < (now() at time zone 'Asia/Manila')::date then
      raise exception using errcode = '23514', message = 'This itinerary''s date has passed. It can''t be changed.';
    end if;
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

-- ITIN-6. Archive (the module's delete action) archives and restores an itinerary, whatever its date.
-- Nothing is deleted (ADR 0003).
create function public.itinerary_set_archived(p_id uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_permission('itinerary', 'view') or not public.has_permission('itinerary', 'delete') then
    raise exception using errcode = '42501', message = 'You don''t have permission to archive itineraries.';
  end if;
  update public.itineraries set archived_at = case when p_archived then now() end
    where id = p_id and (archived_at is not null) is distinct from p_archived;
  if not found then
    raise exception using errcode = '23514', message = case when p_archived
      then 'This itinerary is already archived or gone. Refresh the page.'
      else 'This itinerary isn''t archived or is gone. Refresh the page.' end;
  end if;
end;
$$;

-- ITIN-5. The list as before, with the vehicle's id and the people's ids in the same order as their
-- names, for the employee filter and the edit form.
drop function public.itinerary_list();
create function public.itinerary_list()
returns table (
  id uuid, itinerary_date date, departure_time time, vehicle text, people text[], stops integer, archived_at timestamptz,
  vehicle_id uuid, employee_ids uuid[]
)
language sql stable security definer set search_path = '' as $$
  select i.id, i.itinerary_date, i.departure_time, v.name,
    array(select e.first_name || ' ' || e.last_name from public.itinerary_people p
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
$$;

revoke execute on function public.itinerary_children_lock from public, anon, authenticated;
revoke execute on function public.itinerary_set_archived, public.itinerary_list from public, anon;
grant execute on function public.itinerary_set_archived, public.itinerary_list to authenticated;
