-- ITIN-7. What the clash warnings need: each itinerary from today on with its vehicle id
-- and its people's ids and names. Archived ones are included; the warning logic ignores them.
create function public.itinerary_busy()
returns table (
  id uuid, itinerary_date date, departure_time time, vehicle_id uuid,
  people_ids uuid[], people text[], archived_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select i.id, i.itinerary_date, i.departure_time, i.vehicle_id,
    array(select p.employee_id from public.itinerary_people p
          join public.employees e on e.id = p.employee_id
          where p.itinerary_id = i.id order by e.last_name, e.first_name),
    array(select e.first_name || ' ' || e.last_name from public.itinerary_people p
          join public.employees e on e.id = p.employee_id
          where p.itinerary_id = i.id order by e.last_name, e.first_name),
    i.archived_at
  from public.itineraries i
  where i.itinerary_date >= (now() at time zone 'Asia/Manila')::date
    and (public.has_permission('itinerary', 'view') or public.has_permission('itinerary', 'create')
         or public.has_permission('itinerary', 'edit'));
$$;

revoke execute on function public.itinerary_busy from public, anon;
grant execute on function public.itinerary_busy to authenticated;
