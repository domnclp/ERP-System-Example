-- Days saved before sessions existed get their morning and afternoon from their
-- one time in and out, split at the lunch break. A time in from the morning's
-- end goes to the afternoon, and a time out before the afternoon's start to the
-- morning, so a time inside the lunch hour never makes a session end before it
-- starts. The trigger that splits an old writer's day follows the same rule.

create or replace function public.attendance_split_kind(p_status public.attendance_status, p_in time, p_out time, s public.payroll_settings)
returns text
language sql stable set search_path = ''
as $$
  select case
    when p_status = 'half_day' then case when p_in is null or p_in < s.morning_end then 'morning' else 'afternoon' end
    when p_out is not null and p_out < s.afternoon_start then 'morning'
    when p_in is not null and p_in >= s.morning_end then 'afternoon'
    else 'both' end;
$$;

create or replace function public.attendance_days_from_sessions()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  s public.payroll_settings;
  kind text;
  m_full boolean; m_none boolean; a_full boolean; a_none boolean;
begin
  if new.status not in ('present', 'half_day') then
    new.morning_in := null; new.morning_out := null; new.afternoon_in := null; new.afternoon_out := null;
    return new;
  end if;

  -- An old writer: only time_in and time_out came, so split them at the lunch break.
  if (tg_op = 'INSERT' and num_nonnulls(new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out) = 0
        and num_nonnulls(new.time_in, new.time_out) > 0)
     or (tg_op = 'UPDATE' and (new.time_in, new.time_out) is distinct from (old.time_in, old.time_out)
        and (new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out)
            is not distinct from (old.morning_in, old.morning_out, old.afternoon_in, old.afternoon_out)) then
    select * into s from public.payroll_settings limit 1;
    kind := public.attendance_split_kind(new.status, new.time_in, new.time_out, s);
    -- A missing time in or out stays missing in its session.
    new.morning_in := case when kind in ('morning', 'both') then new.time_in end;
    new.morning_out := case when kind = 'morning' then new.time_out when kind = 'both' then s.morning_end end;
    new.afternoon_in := case when kind = 'afternoon' then new.time_in when kind = 'both' then s.afternoon_start end;
    new.afternoon_out := case when kind in ('afternoon', 'both') then new.time_out end;
  end if;

  if num_nonnulls(new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out) = 0 then
    return new;
  end if;

  m_full := num_nonnulls(new.morning_in, new.morning_out) = 2;
  m_none := num_nonnulls(new.morning_in, new.morning_out) = 0;
  a_full := num_nonnulls(new.afternoon_in, new.afternoon_out) = 2;
  a_none := num_nonnulls(new.afternoon_in, new.afternoon_out) = 0;
  new.status := case when (m_full and a_none) or (a_full and m_none) then 'half_day' else 'present' end;
  new.time_in := case
    when (not m_full and not m_none and new.morning_in is null) or (not a_full and not a_none and new.afternoon_in is null) then null
    else coalesce(new.morning_in, new.afternoon_in) end;
  new.time_out := case
    when (not m_full and not m_none and new.morning_out is null) or (not a_full and not a_none and new.afternoon_out is null) then null
    else coalesce(new.afternoon_out, new.morning_out) end;
  return new;
end;
$$;

-- The backfill keeps status, decisions and updated_at as they were, so nothing
-- already decided or paid changes: the guard, touch and trail triggers are off
-- for this one write (locked cutoffs included).
alter table public.attendance_days disable trigger user;

with split as (
  select d.id, d.time_in, d.time_out, s.morning_end, s.afternoon_start,
         public.attendance_split_kind(d.status, d.time_in, d.time_out, s) as kind
  from public.attendance_days d cross join public.payroll_settings s
  where d.status in ('present', 'half_day')
    and num_nonnulls(d.time_in, d.time_out) > 0
    and num_nonnulls(d.morning_in, d.morning_out, d.afternoon_in, d.afternoon_out) = 0
)
update public.attendance_days d
set morning_in = case when split.kind in ('morning', 'both') then split.time_in end,
    morning_out = case when split.kind = 'morning' then split.time_out when split.kind = 'both' then split.morning_end end,
    afternoon_in = case when split.kind = 'afternoon' then split.time_in when split.kind = 'both' then split.afternoon_start end,
    afternoon_out = case when split.kind in ('afternoon', 'both') then split.time_out end
from split
where split.id = d.id;

alter table public.attendance_days enable trigger user;
