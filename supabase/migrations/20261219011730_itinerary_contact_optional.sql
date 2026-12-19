-- ITIN-3, ITIN-4: a stop's contact person and contact number are optional. A blank one is saved as null.
-- A number that is given still has to be 09 and 9 more digits.
alter table public.itinerary_stops
  alter column contact_person drop not null,
  alter column contact_number drop not null;

-- The save as before, with a blank contact person or contact number allowed.
create or replace function public.itinerary_save(
  p_id uuid, p_date date, p_vehicle uuid, p_departure time, p_people uuid[], p_stops jsonb,
  p_start text default null, p_end text default null, p_finish_at_last_stop boolean default false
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
  if exists (select from jsonb_array_elements(p_stops) s where nullif(s ->> 'contact_number', '') !~ '^09[0-9]{9}$') then
    raise exception using errcode = '23514', message = 'Enter a mobile number like 0917 123 4567.';
  end if;

  if creating then
    insert into public.itineraries (id, itinerary_date, vehicle_id, departure_time, prepared_by, start_place_id, end_place_id, finish_at_last_stop)
      values (p_id, p_date, p_vehicle, p_departure, auth.uid(), p_start, p_end, coalesce(p_finish_at_last_stop, false));
  else
    update public.itineraries set itinerary_date = p_date, vehicle_id = p_vehicle, departure_time = p_departure,
        start_place_id = p_start, end_place_id = p_end, finish_at_last_stop = coalesce(p_finish_at_last_stop, false)
      where id = p_id;
    delete from public.itinerary_people where itinerary_id = p_id;
    delete from public.itinerary_stops where itinerary_id = p_id;
  end if;

  insert into public.itinerary_people (itinerary_id, employee_id)
    select distinct p_id, e from unnest(p_people) e;
  insert into public.itinerary_stops (itinerary_id, position, stop_time, purpose, contact_person, contact_number, instructions, place_id)
    select p_id, s.n, (s.v ->> 'time')::time, s.v ->> 'purpose', nullif(btrim(s.v ->> 'contact_person'), ''), nullif(s.v ->> 'contact_number', ''),
           nullif(btrim(s.v ->> 'instructions'), ''), nullif(s.v ->> 'place_id', '')
    from jsonb_array_elements(p_stops) with ordinality s(v, n);
end;
$$;
