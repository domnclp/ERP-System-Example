-- Two sessions a day (Super Admin, 2026-11-14): each attendance day records a
-- morning time in and out and an afternoon time in and out. The database works
-- out a timed day from them, so the sheet, import, Fill in and the terminal agree:
--   both sessions with both times                      -> present
--   one session with both times, the other with none   -> half_day (a request)
--   a session with only one time                       -> present, missing a time
-- A day with no session times keeps the status it was given (a half day picked
-- by hand on a rest day, say).
--
-- Expand step: time_in and time_out stay, kept from the sessions, so late,
-- undertime, overtime and Needs a look read them unchanged until their own
-- tickets move over. A missing session time leaves the matching end empty, so
-- "Missing time in/out" still shows. A writer that still sends only time_in and
-- time_out (import, Fill in, the scripts) is split at the lunch break.

alter table public.attendance_days
  add column morning_in time,
  add column morning_out time,
  add column afternoon_in time,
  add column afternoon_out time,
  add constraint attendance_days_morning check (morning_out is null or morning_in is null or morning_out > morning_in),
  add constraint attendance_days_afternoon check (afternoon_out is null or afternoon_in is null or afternoon_out > afternoon_in);

-- Named to sort first, so the other before-triggers see the worked-out status.
create function public.attendance_days_from_sessions()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  s public.payroll_settings;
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
    if new.status = 'half_day' then
      if new.time_in is null or new.time_in < s.afternoon_start then
        new.morning_in := new.time_in; new.morning_out := new.time_out; new.afternoon_in := null; new.afternoon_out := null;
      else
        new.morning_in := null; new.morning_out := null; new.afternoon_in := new.time_in; new.afternoon_out := new.time_out;
      end if;
    elsif new.time_out is not null and new.time_out <= s.morning_end then
      new.morning_in := new.time_in; new.morning_out := new.time_out; new.afternoon_in := null; new.afternoon_out := null;
    elsif new.time_in is not null and new.time_in >= s.afternoon_start then
      new.morning_in := null; new.morning_out := null; new.afternoon_in := new.time_in; new.afternoon_out := new.time_out;
    else
      -- A missing time in or out stays missing in its session.
      new.morning_in := new.time_in; new.morning_out := s.morning_end;
      new.afternoon_in := s.afternoon_start; new.afternoon_out := new.time_out;
    end if;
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

create trigger attendance_days_aa_sessions
  before insert or update on public.attendance_days
  for each row execute function public.attendance_days_from_sessions();

