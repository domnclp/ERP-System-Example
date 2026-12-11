-- Paternity leave (PAY-27, RA 8187): a married man, on or after a recorded
-- delivery, 7 working days per delivery, the first 4 deliveries only. The
-- database refuses any other day. Each day waits as a day request (ATT-6).

-- The statuses that make a day request, in one place, so each new leave kind
-- joins the requests and the review gate here.
create function public.attendance_is_day_request(p_status public.attendance_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('half_day', 'absent', 'leave', 'sick_leave', 'paternity_leave');
$$;

-- Whether one statutory leave kind is open to an employee on a date, and the
-- days left. reason says, in plain words, which detail to fix; it is null when
-- the kind is open, even with no days left, so the sheet can say "No days left".
-- p_except leaves one attendance day out of the days used (the one being saved).
-- Security definer: it reads personal details and deliveries that only Payroll
-- Approve may read, so it is not callable from the API.
create function public.statutory_leave_check(p_employee uuid, p_date date, p_status public.attendance_status, p_except uuid)
returns table (days_left integer, reason text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pd public.employee_personal_details;
  dl record;
  day_off text;
  used integer;
begin
  if p_status <> 'paternity_leave' then
    return;
  end if;
  -- As in attendance_leave_within_balance: a holiday off work wins over the rest day.
  select coalesce(
    (select h.name from public.holidays h
      where h.holiday_date = p_date and h.archived_at is null and h.kind in ('regular', 'special_non_working')),
    (select 'a rest day' from public.payroll_settings s where extract(dow from p_date)::int = any (s.rest_days))
  ) into day_off;
  if day_off is not null then
    return query select 0, format('%s is %s, not a working day. Leave is only for working days.', to_char(p_date, 'FMMon FMDD'), day_off);
    return;
  end if;

  select * into pd from public.employee_personal_details where employee_id = p_employee;
  if pd.sex is distinct from 'male' then
    return query select 0, 'Paternity leave is for a married man. Set the sex to Male on the employee page.';
    return;
  end if;
  if pd.civil_status is distinct from 'married' then
    return query select 0, 'Paternity leave is for a married man. Set his civil status to Married on the employee page.';
    return;
  end if;

  -- The day belongs to the latest delivery on or before it.
  -- shortcut: days for an earlier delivery can't be taken after a later one; split by a chosen delivery if that ever happens.
  select x.delivered_on, x.n, x.next_on into dl from (
    select d.delivered_on, row_number() over w as n, lead(d.delivered_on) over w as next_on
    from public.deliveries d
    where d.employee_id = p_employee and d.archived_at is null
    window w as (order by d.delivered_on, d.created_at, d.id)
  ) x
  where x.delivered_on <= p_date
  order by x.n desc
  limit 1;
  if not found then
    return query select 0, 'Paternity leave starts on or after a delivery. Record the delivery on the employee page.';
    return;
  end if;
  if dl.n > 4 then
    return query select 0, format('Paternity leave covers the first 4 deliveries only. The %s delivery is number %s.', to_char(dl.delivered_on, 'FMMon FMDD, YYYY'), dl.n);
    return;
  end if;

  select count(*) into used from public.attendance_days a
  where a.employee_id = p_employee and a.archived_at is null and a.status = 'paternity_leave'
    and a.work_date >= dl.delivered_on and (dl.next_on is null or a.work_date < dl.next_on)
    and a.id is distinct from p_except;
  return query select greatest(7 - used, 0), null::text;
end;
$$;
revoke execute on function public.statutory_leave_check(uuid, date, public.attendance_status, uuid) from public, anon, authenticated;

-- Refuses a statutory leave day nobody qualifies for, or past its cap. Like
-- the leave balance check, it runs on every save of the day, so a decision
-- on a day whose details changed is checked again.
create function public.attendance_statutory_leave_qualifies()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
begin
  if new.archived_at is not null then
    return new;
  end if;
  select * into c from public.statutory_leave_check(new.employee_id, new.work_date, new.status, new.id);
  if not found then
    return new;
  end if;
  if c.reason is not null then
    raise exception '%', c.reason using errcode = '23514';
  end if;
  if c.days_left < 1 then
    raise exception 'All 7 days of paternity leave for this delivery are used.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger attendance_days_statutory_leave before insert or update on public.attendance_days
  for each row execute function public.attendance_statutory_leave_qualifies();

-- What the sheet's picker may show (PAY-27): for one employee and each date
-- from p_from to p_to, each statutory kind's days left and why it's closed.
-- No personal details, so anyone who can see the sheet may call it.
create function public.statutory_leave_open(p_employee uuid, p_from date, p_to date)
returns table (work_date date, status public.attendance_status, days_left integer, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select g.day::date, k.status, c.days_left, c.reason
  from generate_series(p_from, p_to, interval '1 day') g(day)
  cross join (values ('paternity_leave'::public.attendance_status)) k(status)
  cross join lateral public.statutory_leave_check(p_employee, g.day::date, k.status, null) c
  where public.has_permission('payroll', 'view') and p_to - p_from <= 31;
$$;
revoke execute on function public.statutory_leave_open(uuid, date, date) from public, anon;
grant execute on function public.statutory_leave_open(uuid, date, date) to authenticated;

-- As before, with the day request statuses from attendance_is_day_request.
CREATE OR REPLACE FUNCTION public.decide_day_request(p_day_id uuid, p_cutoff_id uuid, p_updated_at timestamp with time zone, p_decision text, p_replacement attendance_status DEFAULT NULL::attendance_status, p_day_off_work boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cutoff public.cutoffs;
  day public.attendance_days;
  day_off_work boolean;
  regular_holiday boolean;
begin
  if not public.has_permission('payroll', 'approve') then
    raise exception 'Deciding a request needs Payroll Approve.' using errcode = '42501';
  end if;

  select * into cutoff from public.cutoffs
    where id = p_cutoff_id and status = 'open' and archived_at is null for share;
  if not found then
    raise exception 'This cutoff is no longer Open.' using errcode = '23514';
  end if;

  select * into day from public.attendance_days where id = p_day_id and archived_at is null
    and work_date between cutoff.period_start and cutoff.period_end for update;
  if not found or day.updated_at is distinct from p_updated_at then
    raise exception 'This day has changed. Reload the sheet and try again.' using errcode = '23514';
  end if;

  if p_decision = 'undo' and day.day_decision is not null then
    update public.attendance_days
    set status = coalesce(day.requested_status, day.status),
        morning_in = case when day.requested_status is not null then day.requested_morning_in else day.morning_in end,
        morning_out = case when day.requested_status is not null then day.requested_morning_out else day.morning_out end,
        afternoon_in = case when day.requested_status is not null then day.requested_afternoon_in else day.afternoon_in end,
        afternoon_out = case when day.requested_status is not null then day.requested_afternoon_out else day.afternoon_out end,
        excused = coalesce(day.requested_excused, day.excused),
        day_decision = null, day_request_off = null,
        requested_status = null, requested_morning_in = null, requested_morning_out = null,
        requested_afternoon_in = null, requested_afternoon_out = null, requested_excused = null
    where id = day.id;
    return;
  end if;

  select coalesce(public.attendance_is_day_off(day.work_date, s.rest_days), false)
    into day_off_work from public.payroll_settings s;
  day_off_work := day.status in ('present', 'half_day') and coalesce(day_off_work, false);
  if p_day_off_work is not null and p_day_off_work <> day_off_work then
    raise exception 'This request has changed. Reload the sheet and try again.' using errcode = '23514';
  end if;
  select exists (select 1 from public.holidays where holiday_date = day.work_date
    and kind = 'regular' and archived_at is null) into regular_holiday;

  if (day.day_decision is not null and coalesce(day.day_request_off, day_off_work) = day_off_work)
     or (not day_off_work and not public.attendance_is_day_request(day.status))
     or p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'This request is no longer waiting. Reload the sheet.' using errcode = '23514';
  end if;

  if p_decision = 'rejected' then
    if day_off_work then
      p_replacement := case when regular_holiday then 'holiday' else 'rest_day' end::public.attendance_status;
    elsif p_replacement is null or p_replacement not in ('present', 'half_day', 'absent') then
      raise exception 'Choose Present, Half day or Absent.' using errcode = '23514';
    elsif day.status = 'half_day' and p_replacement <> 'absent'
      and num_nonnulls(day.morning_in, day.morning_out, day.afternoon_in, day.afternoon_out) > 0 then
      raise exception 'A half day from the times can only be turned down as Absent. To make it Present, enter the other session''s times.' using errcode = '23514';
    end if;
    update public.attendance_days
    set status = p_replacement,
        morning_in = case when p_replacement in ('present', 'half_day') then day.morning_in end,
        morning_out = case when p_replacement in ('present', 'half_day') then day.morning_out end,
        afternoon_in = case when p_replacement in ('present', 'half_day') then day.afternoon_in end,
        afternoon_out = case when p_replacement in ('present', 'half_day') then day.afternoon_out end,
        excused = day.excused and p_replacement in ('present', 'half_day'),
        day_decision = 'rejected', day_request_off = day_off_work,
        requested_status = day.status, requested_morning_in = day.morning_in, requested_morning_out = day.morning_out,
        requested_afternoon_in = day.afternoon_in, requested_afternoon_out = day.afternoon_out, requested_excused = day.excused
    where id = day.id;
  else
    update public.attendance_days set day_decision = 'approved', day_request_off = day_off_work,
      requested_status = null, requested_morning_in = null, requested_morning_out = null,
        requested_afternoon_in = null, requested_afternoon_out = null, requested_excused = null
    where id = day.id;
  end if;
end;
$function$

;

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
      + (public.attendance_overtime_minutes(d.status, coalesce(d.afternoon_out, d.morning_out), s.work_end) > 0 and d.overtime_decision is null)::integer as waiting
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
$function$

;
