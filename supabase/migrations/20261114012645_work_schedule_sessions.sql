-- The work day as two sessions (Super Admin, 2026-11-14): morning 07:30 to
-- 12:00 and afternoon 13:00 to 17:00, with a paid 15-minute short break in
-- each. work_start stays the morning's start and work_end the afternoon's end.
-- The hourly rate is the daily rate over the paid hours: both sessions less
-- both short breaks (ATT-7). break_minutes goes: the lunch is the gap between
-- the sessions.

alter table public.payroll_settings
  drop constraint payroll_settings_work_day,
  add column morning_end time not null default '12:00',
  add column afternoon_start time not null default '13:00',
  add column morning_break_start time not null default '10:00',
  add column morning_break_end time not null default '10:15',
  add column afternoon_break_start time not null default '15:00',
  add column afternoon_break_end time not null default '15:15',
  alter column work_start set default '07:30';

update public.payroll_settings set work_start = '07:30', work_end = '17:00';

alter table public.payroll_settings
  add constraint payroll_settings_work_day check (
    work_start < morning_end and morning_end <= afternoon_start and afternoon_start < work_end
    and work_start <= morning_break_start and morning_break_start < morning_break_end and morning_break_end <= morning_end
    and afternoon_start <= afternoon_break_start and afternoon_break_start < afternoon_break_end and afternoon_break_end <= work_end
  );

-- Until late and undertime are counted per session (ticket 03): late from the
-- morning start, or from the afternoon start for a half day that arrived after
-- the morning ended; undertime from the afternoon end.
create or replace function public.attendance_short_minutes(d public.attendance_days, s public.payroll_settings)
returns table (late integer, undertime integer)
language sql stable set search_path = ''
as $$
  with clock as (
    select public.attendance_clock_minutes(d.time_in) as arrived,
           public.attendance_clock_minutes(d.time_out) as left_at,
           public.attendance_clock_minutes(s.work_end) as work_end,
           case when d.status = 'half_day'
                 and public.attendance_clock_minutes(d.time_in) >= public.attendance_clock_minutes(s.morning_end)
             then public.attendance_clock_minutes(s.afternoon_start)
             else public.attendance_clock_minutes(s.work_start) end as shift_start
  )
  select case when d.status in ('present', 'half_day') and arrived > shift_start + s.grace_minutes
           then arrived - shift_start else 0 end,
         case when d.status = 'present' and left_at < work_end
           then work_end - left_at else 0 end
  from clock;
$$;

alter table public.payroll_settings drop column break_minutes;
