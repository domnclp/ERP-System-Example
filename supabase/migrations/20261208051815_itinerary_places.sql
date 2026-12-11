-- ITIN-8: Google places on stops, the start and end of an itinerary, and the Office place on the Employer.
-- Only Google place IDs are kept, never Google names, addresses or coordinates (Google's terms, research.md §4).
-- A place ID is letters, digits, "-" and "_", so a name or an address can't be saved in its place.

alter table public.itineraries
  add column start_place_id text constraint itineraries_start_place_id check (start_place_id ~ '^[A-Za-z0-9_-]+$' and char_length(start_place_id) <= 1000),
  add column end_place_id text constraint itineraries_end_place_id check (end_place_id ~ '^[A-Za-z0-9_-]+$' and char_length(end_place_id) <= 1000),
  add column finish_at_last_stop boolean not null default false,
  add constraint itineraries_finish_or_end check (not (finish_at_last_stop and end_place_id is not null));

alter table public.itinerary_stops
  add column place_id text constraint itinerary_stops_place_id check (place_id ~ '^[A-Za-z0-9_-]+$' and char_length(place_id) <= 1000);

-- The Office place: where each new itinerary starts and ends. Only the Super Admin changes it,
-- through the Employer's existing update policy.
alter table public.employer
  add column office_place_id text constraint employer_office_place_id check (office_place_id ~ '^[A-Za-z0-9_-]+$' and char_length(office_place_id) <= 1000);

-- ITIN-8. The Office place, for Itinerary View without Payroll View (the Employer needs Payroll View).
create function public.itinerary_office_place()
returns text language sql stable security definer set search_path = '' as $$
  select e.office_place_id from public.employer e where public.has_permission('itinerary', 'view');
$$;

-- ITIN-2 to ITIN-8. The save as before, with the start, the end or "Finish at the last stop", and a place on each stop.
-- The itinerary_guard and itinerary_children_lock triggers already cover the new columns once the date has passed.
drop function public.itinerary_save(uuid, date, uuid, time, uuid[], jsonb);
create function public.itinerary_save(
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
  if exists (select from jsonb_array_elements(p_stops) s where coalesce(s ->> 'contact_number', '') !~ '^09[0-9]{9}$') then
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
    select p_id, s.n, (s.v ->> 'time')::time, s.v ->> 'purpose', s.v ->> 'contact_person', s.v ->> 'contact_number',
           nullif(btrim(s.v ->> 'instructions'), ''), nullif(s.v ->> 'place_id', '')
    from jsonb_array_elements(p_stops) with ordinality s(v, n);
end;
$$;

revoke execute on function public.itinerary_save, public.itinerary_office_place from public, anon;
grant execute on function public.itinerary_save, public.itinerary_office_place to authenticated;
