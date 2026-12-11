-- Field-day overtime (ATT-6, PAY-11, D10): on a Present field day, every
-- minute past time in + 480, with no cut-offs. Office days count as before.
-- Matches overtimeMinutes in src/lib/attendance-requests.ts. The overtime
-- decision and the waiting count pass the day's flag; a field day's time in is
-- morning_in and its time out afternoon_out.
drop function public.attendance_overtime_minutes(public.attendance_status, time, time, time, time, boolean);
create function public.attendance_overtime_minutes(p_status public.attendance_status, p_in time, p_out time, p_start time, p_end time,
  p_next_day boolean default false, p_field_day boolean default false)
returns integer language sql immutable set search_path = ''
as $$
  select case when p_status = 'present' and p_in is not null and p_out is not null then
    case when p_field_day then greatest(worked.out_at - public.attendance_clock_minutes(p_in) - 480, 0)
    else (case when early > 30 then early else 0 end) + (case when late >= 30 then late else 0 end) end
  else 0 end
  from (select public.attendance_clock_minutes(p_start) - public.attendance_clock_minutes(p_in) as early,
               public.attendance_clock_minutes(p_out) + case when p_next_day then 1440 else 0 end
                 - public.attendance_clock_minutes(p_end) as late,
               public.attendance_clock_minutes(p_out) + case when p_next_day then 1440 else 0 end as out_at) worked;
$$;

CREATE OR REPLACE FUNCTION public.decide_day_overtime(p_day_id uuid, p_cutoff_id uuid, p_updated_at timestamp with time zone, p_decision text, p_minutes integer DEFAULT NULL::integer, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c public.cutoffs;
  d public.attendance_days;
  s public.payroll_settings;
  max_minutes integer;
  reason text := nullif(btrim(p_reason), '');
begin
  if not public.has_permission('attendance', 'approve') then
    raise exception 'Deciding a request needs Attendance Approve.' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected', 'undo') then
    raise exception 'Choose an overtime decision.' using errcode = '23514';
  end if;
  select * into c from public.cutoffs where id = p_cutoff_id and status = 'open' and archived_at is null for share;
  if not found then
    raise exception 'This cutoff is no longer Open.' using errcode = '23514';
  end if;
  select * into d from public.attendance_days where id = p_day_id and archived_at is null
    and work_date between c.period_start and c.period_end for update;
  if not found or d.updated_at is distinct from p_updated_at then
    raise exception 'This day has changed. Reload the sheet and try again.' using errcode = '23514';
  end if;
  select * into s from public.payroll_settings;
  max_minutes := public.attendance_overtime_minutes(d.status,
    case when d.field_day or num_nonnulls(d.morning_in, d.morning_out, d.afternoon_in, d.afternoon_out) = 4 then d.morning_in end,
    coalesce(d.afternoon_out, d.morning_out), s.work_start, s.work_end, d.ends_next_day, d.field_day);
  if (d.overtime_decision is null) <> (p_decision <> 'undo')
      or (p_decision <> 'undo' and max_minutes = 0) then
    raise exception 'This request has changed. Reload the sheet and try again.' using errcode = '23514';
  end if;
  if p_decision = 'approved' and (p_minutes is null or p_minutes < 0 or p_minutes > max_minutes) then
    raise exception 'Enter approved minutes up to %.', max_minutes using errcode = '23514';
  end if;
  if p_decision = 'approved' and (reason is null or char_length(reason) > 300) then
    raise exception 'Give a reason of up to 300 characters.' using errcode = '23514';
  end if;
  update public.attendance_days set overtime_decision = nullif(p_decision, 'undo'),
    overtime_minutes = case when p_decision = 'approved' then p_minutes end,
    overtime_reason = case when p_decision = 'approved' then reason end where id = d.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.waiting_requests(p_cutoff_id uuid)
 RETURNS TABLE(employee_id uuid, waiting integer)
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  with cutoff as (
    select id, period_start, period_end from public.cutoffs
    where id = p_cutoff_id and status in ('open', 'in_review') and archived_at is null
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
