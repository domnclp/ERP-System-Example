-- Fill in present days in one write (speed ticket 03). The app works out the
-- cutoff's working days (rest days and holidays stay in src/lib/cutoffs.ts);
-- this adds a present day at regular hours for every active employee on each
-- of those days that has no live entry yet. It runs as the caller, so the
-- insert policy (Payroll Create), the open-cutoff trigger and the one-per-day
-- index check every row, as a plain insert would.
create function public.fill_present_days(p_days date[], p_time_in time, p_time_out time)
returns integer
language sql
security invoker
set search_path = ''
as $$
  with added as (
    insert into public.attendance_days (employee_id, work_date, status, time_in, time_out, source)
    select e.id, d.day, 'present', p_time_in, p_time_out, 'manual'
    from public.employees e
    cross join unnest(p_days) as d(day)
    where e.archived_at is null
      and e.status = 'active'
      and (e.hire_date is null or d.day >= e.hire_date)
      and not exists (
        select 1 from public.attendance_days a
        where a.employee_id = e.id and a.work_date = d.day and a.archived_at is null
      )
    returning 1
  )
  select count(*)::integer from added;
$$;

revoke execute on function public.fill_present_days from public, anon;
grant execute on function public.fill_present_days to authenticated;
