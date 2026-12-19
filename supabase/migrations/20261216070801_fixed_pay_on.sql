-- Fixed pay (PAY-28, fixed-pay ticket 03): Attendance needs to know who is on
-- fixed pay, to show the notice and to stop asking for their attendance.
-- Attendance never reads pay (ACC), so this gives only the employees on fixed
-- pay on a date: no switch dates, no history, no amounts. The table stays
-- Payroll View only.

create function public.fixed_pay_on(p_date date)
returns table (employee_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select b.employee_id
  from (
    -- Each employee's latest switch on or before the date.
    select distinct on (r.employee_id) r.employee_id, r.basis
    from public.employee_pay_basis r
    where r.archived_at is null and r.start_date <= p_date
    order by r.employee_id, r.start_date desc
  ) b
  where b.basis = 'fixed'
    -- Admins with Attendance or Payroll View; trusted code (no session) too,
    -- so the review gate and scripts count the same way.
    and (coalesce(auth.jwt() ->> 'role', '') not in ('anon', 'authenticated')
      or public.has_permission('attendance', 'view')
      or public.has_permission('payroll', 'view'));
$$;
revoke execute on function public.fixed_pay_on(date) from public, anon;
grant execute on function public.fixed_pay_on(date) to authenticated;

-- waiting_requests reads fixed pay through fixed_pay_on, so an admin with
-- Attendance View and no Payroll View gets the same count. Otherwise unchanged
-- from fixed_pay_waiting_requests.
create or replace function public.waiting_requests(p_cutoff_id uuid)
 RETURNS TABLE(employee_id uuid, waiting integer)
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  with cutoff as (
    select id, period_start, period_end from public.cutoffs
    where id = p_cutoff_id and status in ('open', 'in_review') and archived_at is null
  ), fixed as (
    -- On fixed pay on the period start, read for Attendance View too.
    select f.employee_id from cutoff c cross join lateral public.fixed_pay_on(c.period_start) f
  ), day_counts as (
    select d.employee_id,
      ((d.day_decision is null or d.day_request_off is not null and d.day_request_off <> kind.day_off_work)
        and (public.attendance_is_day_request(d.status) or kind.day_off_work))::integer
      + (coalesce(m.late, 0) > 0 and d.late_decision is null)::integer
      + (coalesce(m.undertime, 0) > 0 and d.undertime_decision is null)::integer
      + (public.attendance_overtime_minutes(d.status,
    case when d.field_day or num_nonnulls(d.morning_in, d.morning_out, d.afternoon_in, d.afternoon_out) = 4 then d.morning_in end,
    coalesce(d.afternoon_out, d.morning_out), s.work_start, s.work_end, d.ends_next_day, d.field_day) > 0
         and d.overtime_decision is null)::integer as waiting
    from cutoff c join public.attendance_days d on d.work_date between c.period_start and c.period_end
    left join public.payroll_settings s on true
    left join lateral public.attendance_short_minutes(d, s) m on true
    cross join lateral (
      select d.status in ('present', 'half_day') and public.attendance_is_day_off(d.work_date, s.rest_days) as day_off_work
    ) kind
    where d.archived_at is null
      and d.employee_id not in (select employee_id from fixed)
  ), empty_days as (
    select e.id as employee_id, 1 as waiting
    from cutoff c
    cross join public.payroll_settings s
    cross join lateral generate_series(c.period_start, least(c.period_end, (now() at time zone 'Asia/Manila')::date - 1), interval '1 day') g(day)
    join public.employees e on e.archived_at is null and (e.hire_date is null or e.hire_date <= g.day::date)
      and (e.status = 'active' or e.status = 'separated' and g.day::date <= e.separated_on)
    where not public.attendance_is_day_off(g.day::date, s.rest_days)
      and not exists (select 1 from public.attendance_days d
                      where d.employee_id = e.id and d.work_date = g.day::date and d.archived_at is null)
      and e.id not in (select employee_id from fixed)
  ), requests as (
    select employee_id, waiting from day_counts where waiting > 0
    union all
    select employee_id, waiting from empty_days
    union all
    select a.employee_id, 1 from cutoff c join public.cash_advances a on a.cutoff_id = c.id
    where a.archived_at is null and a.decision is null
  )
  select employee_id, sum(waiting)::integer from requests group by employee_id;
$function$;
