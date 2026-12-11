-- ITIN-12 (ADR 0009). Every night an itinerary whose date is more than 7 days past is archived,
-- and one archived more than 30 days ago is deleted with its people and stops.

create extension if not exists pg_cron with schema pg_catalog;

-- ITIN-6 locks a past itinerary's people and stops. Only itinerary_expire may remove them:
-- it sets app.itinerary_expiring for its own transaction. Delete stays revoked for everyone else.
create or replace function public.itinerary_children_lock()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and current_setting('app.itinerary_expiring', true) = 'on' then
    return old;
  end if;
  if exists (select from public.itineraries i
    where i.id = case when tg_op = 'DELETE' then old.itinerary_id else new.itinerary_id end
      and i.itinerary_date < (now() at time zone 'Asia/Manila')::date) then
    raise exception using errcode = '23514', message = 'This itinerary''s date has passed. It can''t be changed.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create function public.itinerary_expire()
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.itineraries set archived_at = now()
    where archived_at is null and itinerary_date < (now() at time zone 'Asia/Manila')::date - 7;

  perform set_config('app.itinerary_expiring', 'on', true);
  delete from public.itinerary_people p using public.itineraries i
    where i.id = p.itinerary_id and i.archived_at < now() - interval '30 days';
  delete from public.itinerary_stops s using public.itineraries i
    where i.id = s.itinerary_id and i.archived_at < now() - interval '30 days';
  delete from public.itineraries where archived_at < now() - interval '30 days';
  perform set_config('app.itinerary_expiring', '', true);
end;
$$;

revoke execute on function public.itinerary_expire from public, anon, authenticated;

-- 16:05 UTC is 00:05 in Manila.
select cron.schedule('itinerary-expire', '5 16 * * *', 'select public.itinerary_expire()');
