-- The day is picked by hand (ATT-6, Super Admin 2026-11-20): a day entered by
-- hand keeps its Present or Half day, and its times only measure late, undertime
-- and overtime. An imported or terminal day has no pick, so its sessions decide.
-- A half day is one session, so one with both sessions is refused.
create or replace function public.attendance_days_from_sessions()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  m integer := num_nonnulls(new.morning_in, new.morning_out);
  a integer := num_nonnulls(new.afternoon_in, new.afternoon_out);
begin
  if new.status not in ('present', 'half_day') then
    new.morning_in := null; new.morning_out := null; new.afternoon_in := null; new.afternoon_out := null;
  elsif new.source <> 'manual' and m + a > 0 then
    new.status := case when (m = 2 and a = 0) or (a = 2 and m = 0) then 'half_day' else 'present' end;
  elsif new.status = 'half_day' and m > 0 and a > 0 then
    raise exception 'A half day has one session. Clear the other session''s times or pick Present.' using errcode = '23514';
  end if;
  return new;
end;
$$;
