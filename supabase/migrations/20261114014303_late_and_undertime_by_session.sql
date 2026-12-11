-- Late and undertime by session (ATT-7, Super Admin 2026-11-14). In each
-- session worked, late is the minutes after its start once past the grace
-- period, counted from the start, and undertime the time left before its end.
-- Both leave out any short break they cover. A session not worked adds
-- nothing: the half day covers it. The app's copy is sessionMinutes in
-- src/lib/attendance.ts; attendance_sessions.test.sql checks the same days.

-- Minutes of the short breaks between two clock minutes.
create function public.attendance_break_minutes(p_from integer, p_to integer, s public.payroll_settings)
returns integer
language sql stable set search_path = ''
as $$
  select greatest(0, least(p_to, public.attendance_clock_minutes(s.morning_break_end)) - greatest(p_from, public.attendance_clock_minutes(s.morning_break_start)))
       + greatest(0, least(p_to, public.attendance_clock_minutes(s.afternoon_break_end)) - greatest(p_from, public.attendance_clock_minutes(s.afternoon_break_start)));
$$;

create or replace function public.attendance_short_minutes(d public.attendance_days, s public.payroll_settings)
returns table (late integer, undertime integer)
language sql stable set search_path = ''
as $$
  with clock as (
    select public.attendance_clock_minutes(d.morning_in) as mi, public.attendance_clock_minutes(d.morning_out) as mo,
           public.attendance_clock_minutes(d.afternoon_in) as ai, public.attendance_clock_minutes(d.afternoon_out) as ao,
           public.attendance_clock_minutes(s.work_start) as ms, public.attendance_clock_minutes(s.morning_end) as me,
           public.attendance_clock_minutes(s.afternoon_start) as afs, public.attendance_clock_minutes(s.work_end) as ae
  )
  select case when d.status not in ('present', 'half_day') then 0 else
           coalesce(case when mi > ms + s.grace_minutes then mi - ms - public.attendance_break_minutes(ms, mi, s) end, 0)
         + coalesce(case when ai > afs + s.grace_minutes then ai - afs - public.attendance_break_minutes(afs, ai, s) end, 0) end,
         case when d.status not in ('present', 'half_day') then 0 else
           coalesce(case when mo < me then me - mo - public.attendance_break_minutes(mo, me, s) end, 0)
         + coalesce(case when ao < ae then ae - ao - public.attendance_break_minutes(ao, ae, s) end, 0) end
  from clock;
$$;
