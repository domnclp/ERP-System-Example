create or replace function public.attendance_short_minutes(d public.attendance_days, s public.payroll_settings)
returns table (late integer, undertime integer)
language sql stable set search_path = ''
as $$
  with clock as (
    select public.attendance_clock_minutes(d.time_in) as arrived,
           public.attendance_clock_minutes(d.time_out) as left_at,
           public.attendance_clock_minutes(s.work_start) as work_start,
           public.attendance_clock_minutes(s.work_end) as work_end
  ), shifts as (
    select *, floor((work_start + work_end - s.break_minutes) / 2.0)::integer as morning_end
    from clock
  ), scheduled as (
    select *, case when d.status = 'half_day' and arrived >= morning_end
      then morning_end + s.break_minutes else work_start end as shift_start
    from shifts
  )
  select case when d.status in ('present', 'half_day') and arrived > shift_start + s.grace_minutes
           then arrived - shift_start else 0 end,
         case when d.status = 'present' and left_at < work_end
           then work_end - left_at else 0 end
  from scheduled;
$$;
