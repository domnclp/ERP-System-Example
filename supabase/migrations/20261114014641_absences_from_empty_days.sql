-- Absences worked out from empty days (ATT-6, Super Admin 2026-11-14): a
-- working day before today (Manila) with no attendance day, for an active
-- employee hired by then, is an absence waiting for a decision. It isn't saved
-- until someone decides it or enters times, so it's counted here, beside the
-- saved requests, and blocks review like them (ATT-10).

create or replace function public.waiting_requests(p_cutoff_id uuid)
returns table (employee_id uuid, waiting integer)
language sql set search_path = ''
as $$
  with cutoff as (
    select id, period_start, period_end from public.cutoffs
    where id = p_cutoff_id and status in ('open', 'in_review') and archived_at is null
  ), day_counts as (
    select d.employee_id,
      ((d.day_decision is null or d.day_request_off is not null and d.day_request_off <> kind.day_off_work)
        and (d.status in ('half_day', 'absent', 'leave', 'sick_leave') or kind.day_off_work))::integer
      + (coalesce(m.late, 0) > 0 and d.late_decision is null)::integer
      + (coalesce(m.undertime, 0) > 0 and d.undertime_decision is null)::integer
      + (public.attendance_overtime_minutes(d.status, d.time_out, s.work_end) > 0 and d.overtime_decision is null)::integer as waiting
    from cutoff c join public.attendance_days d on d.work_date between c.period_start and c.period_end
    left join public.payroll_settings s on true
    left join lateral public.attendance_short_minutes(d, s) m on true
    cross join lateral (
      select d.status in ('present', 'half_day') and public.attendance_is_day_off(d.work_date, s.rest_days) as day_off_work
    ) kind
    where d.archived_at is null
  ), empty_days as (
    select e.id as employee_id, 1 as waiting
    from cutoff c
    cross join public.payroll_settings s
    cross join lateral generate_series(c.period_start, least(c.period_end, (now() at time zone 'Asia/Manila')::date - 1), interval '1 day') g(day)
    join public.employees e on e.status = 'active' and e.archived_at is null and (e.hire_date is null or e.hire_date <= g.day::date)
    where not public.attendance_is_day_off(g.day::date, s.rest_days)
      and not exists (select 1 from public.attendance_days d
                      where d.employee_id = e.id and d.work_date = g.day::date and d.archived_at is null)
  ), requests as (
    select employee_id, waiting from day_counts where waiting > 0
    union all
    select employee_id, waiting from empty_days
    union all
    select a.employee_id, 1 from cutoff c join public.cash_advances a on a.cutoff_id = c.id
    where a.archived_at is null and a.decision is null
  )
  select employee_id, sum(waiting)::integer from requests group by employee_id;
$$;

-- Approving an empty day's absence saves it as Absent and decides it, in one
-- step. Runs as the caller, so saving needs Payroll Create and deciding needs
-- Payroll Approve, as they do one at a time.
create function public.approve_empty_day(p_employee_id uuid, p_cutoff_id uuid, p_date date)
returns void
language plpgsql set search_path = ''
as $$
declare
  day public.attendance_days;
begin
  insert into public.attendance_days (employee_id, work_date, status, source)
  values (p_employee_id, p_date, 'absent', 'manual')
  returning * into day;
  perform public.decide_day_request(day.id, p_cutoff_id, day.updated_at, 'approved');
end;
$$;
