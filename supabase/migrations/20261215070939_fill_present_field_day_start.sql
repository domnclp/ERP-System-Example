-- Fill in present days gives field staff the schedule's start and start + 8 hours
-- (ATT-6), the same as Present on the sheet, instead of a fixed 07:30–15:30.
-- A start of 16:00 or later ends the next day.
create or replace function public.fill_present_days(p_days date[])
returns table(added integer, skipped integer) language sql set search_path = ''
as $$
  with open_days as (
    select e.id as employee_id, d.day, coalesce(j.field_staff, false) as field
    from public.employees e
    left join public.job_designations j on j.id = e.job_designation_id
    cross join unnest(p_days) as d(day)
    where e.archived_at is null
      and (e.status = 'active' or e.status = 'separated' and d.day <= e.separated_on)
      and (e.hire_date is null or d.day >= e.hire_date)
      and not exists (
        select 1 from public.attendance_days a
        where a.employee_id = e.id and a.work_date = d.day and a.archived_at is null
      )
  ), written as (
    insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, ends_next_day, source)
    select o.employee_id, o.day, 'present',
      s.work_start,
      case when not o.field then s.morning_end end,
      case when not o.field then s.afternoon_start end,
      case when o.field then s.work_start + interval '8 hours' else s.work_end end,
      o.field and s.work_start >= '16:00',
      'manual'
    from open_days o
    cross join public.payroll_settings s
    where o.employee_id is distinct from public.own_employee_id()
    returning 1
  )
  select (select count(*)::integer from written),
    (select count(*)::integer from open_days where employee_id = public.own_employee_id());
$$;
