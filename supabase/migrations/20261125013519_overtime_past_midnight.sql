-- A time out after midnight (ATT-6, PAY-11): the afternoon time out can be on
-- the next day, ticked "Next day", up to 07:00. The day belongs to the date it
-- started. Every reader of the afternoon time out reads a next-day time out as
-- 24 hours later: no undertime, and overtime counts across midnight.

alter table public.attendance_days add column ends_next_day boolean not null default false;

alter table public.attendance_days drop constraint attendance_days_afternoon;
alter table public.attendance_days add constraint attendance_days_afternoon
  check (afternoon_out is null or afternoon_in is null or ends_next_day or afternoon_out > afternoon_in);
alter table public.attendance_days add constraint attendance_days_next_day
  check (not ends_next_day or afternoon_out is null
    or (afternoon_out <= '07:00' and (afternoon_in is null or afternoon_out <= afternoon_in)));

-- A tick without a time out is dropped, except on a turned-down day keeping its
-- times for Undo (decide_day_request): Undo puts the times back with the tick.
create or replace function public.attendance_days_from_sessions()
returns trigger language plpgsql set search_path = ''
as $$
declare
  m integer := num_nonnulls(new.morning_in, new.morning_out);
  a integer := num_nonnulls(new.afternoon_in, new.afternoon_out);
begin
  if new.status not in ('present', 'half_day') then
    new.morning_in := null; new.morning_out := null; new.afternoon_in := null; new.afternoon_out := null;
  elsif new.source <> 'manual' and m + a > 0 then
    new.status := case when (m = 2 and a = 0) or (a = 2 and m = 0) then 'half_day' else 'present' end;
  elsif new.status = 'half_day' and m > 0 and a > 0 then
    raise exception 'A half day has one session. Clear the other session''s times or pick Present.' using errcode = '23514';
  end if;
  if new.afternoon_out is null and new.requested_status is null then
    new.ends_next_day := false;
  end if;
  return new;
end;
$$;

-- Undertime: a next-day time out is past the end, so it has none (PAY-13).
create or replace function public.attendance_short_minutes(d public.attendance_days, s public.payroll_settings)
returns table(late integer, undertime integer) language sql stable set search_path = ''
as $$
  with clock as (
    select public.attendance_clock_minutes(d.morning_in) as mi, public.attendance_clock_minutes(d.morning_out) as mo,
           public.attendance_clock_minutes(d.afternoon_in) as ai,
           public.attendance_clock_minutes(d.afternoon_out) + case when d.ends_next_day then 1440 else 0 end as ao,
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

-- The overtime count takes the tick: a next-day time out is 24 hours later.
-- Matches overtimeMinutes in src/lib/attendance-requests.ts.
drop function public.attendance_overtime_minutes(public.attendance_status, time, time, time, time);
create function public.attendance_overtime_minutes(p_status public.attendance_status, p_in time, p_out time, p_start time, p_end time, p_next_day boolean default false)
returns integer language sql immutable set search_path = ''
as $$
  select case when p_status = 'present' and p_in is not null and p_out is not null then
    (case when early > 30 then early else 0 end) + (case when late >= 30 then late else 0 end)
  else 0 end
  from (select public.attendance_clock_minutes(p_start) - public.attendance_clock_minutes(p_in) as early,
               public.attendance_clock_minutes(p_out) + case when p_next_day then 1440 else 0 end
                 - public.attendance_clock_minutes(p_end) as late) worked;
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
  if not public.has_permission('payroll', 'approve') then
    raise exception 'Deciding a request needs Payroll Approve.' using errcode = '42501';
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
    case when num_nonnulls(d.morning_in, d.morning_out, d.afternoon_in, d.afternoon_out) = 4 then d.morning_in end,
    coalesce(d.afternoon_out, d.morning_out), s.work_start, s.work_end, d.ends_next_day);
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
    case when num_nonnulls(d.morning_in, d.morning_out, d.afternoon_in, d.afternoon_out) = 4 then d.morning_in end,
    coalesce(d.afternoon_out, d.morning_out), s.work_start, s.work_end, d.ends_next_day) > 0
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

-- Ticking or clearing Next day changes the day's minutes, so it counts as an
-- edit: it records who entered it and clears late, undertime and overtime decisions.
CREATE OR REPLACE FUNCTION public.attendance_trail()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    new.entered_by := coalesce(auth.uid(), new.entered_by);
    new.entered_at := now();
    new.excused_by := case when new.excused then auth.uid() end;
    new.excused_at := case when new.excused then now() end;
    return new;
  end if;

  if (new.status, new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out, new.ends_next_day) is distinct from (old.status, old.morning_in, old.morning_out, old.afternoon_in, old.afternoon_out, old.ends_next_day) then
    new.entered_by := auth.uid();
    new.entered_at := now();
  else
    new.entered_by := old.entered_by;
    new.entered_at := old.entered_at;
  end if;

  if new.excused is distinct from old.excused then
    new.excused_by := case when new.excused then auth.uid() end;
    new.excused_at := case when new.excused then now() end;
  else
    new.excused_by := old.excused_by;
    new.excused_at := old.excused_at;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.attendance_time_request_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    if new.excused or num_nonnulls(new.late_decision, new.late_reason, new.late_decided_by, new.late_decided_at,
      new.undertime_decision, new.undertime_reason, new.undertime_decided_by, new.undertime_decided_at) > 0 then
      raise exception 'Save the day before deciding its requests.' using errcode = '42501';
    end if;
    return new;
  end if;

  if current_user = 'postgres' and public.has_permission('payroll', 'approve') then
    if new.late_decision is distinct from old.late_decision then
      new.late_decided_by := auth.uid();
      new.late_decided_at := now();
      return new;
    elsif new.undertime_decision is distinct from old.undertime_decision then
      new.undertime_decided_by := auth.uid();
      new.undertime_decided_at := now();
      return new;
    end if;
  end if;

  if (new.excused, new.late_decision, new.late_reason, new.late_decided_by, new.late_decided_at,
      new.undertime_decision, new.undertime_reason, new.undertime_decided_by, new.undertime_decided_at)
     is distinct from
     (old.excused, old.late_decision, old.late_reason, old.late_decided_by, old.late_decided_at,
      old.undertime_decision, old.undertime_reason, old.undertime_decided_by, old.undertime_decided_at) then
    raise exception 'Use the request actions to decide late or undertime.' using errcode = '42501';
  end if;

  if (new.status, new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out, new.ends_next_day, new.work_date, new.employee_id, new.archived_at)
     is distinct from (old.status, old.morning_in, old.morning_out, old.afternoon_in, old.afternoon_out, old.ends_next_day, old.work_date, old.employee_id, old.archived_at) then
    new.late_decision := null;
    new.late_reason := null;
    new.late_decided_by := null;
    new.late_decided_at := null;
    new.undertime_decision := null;
    new.undertime_reason := null;
    new.undertime_decided_by := null;
    new.undertime_decided_at := null;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.attendance_overtime_request_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    if num_nonnulls(new.overtime_decision, new.overtime_minutes, new.overtime_reason, new.overtime_decided_by,
      new.overtime_decided_at) > 0 then
      raise exception 'Save the day before deciding overtime.' using errcode = '42501';
    end if;
    return new;
  end if;
  if current_user = 'postgres' and public.has_permission('payroll', 'approve')
     and new.overtime_decision is distinct from old.overtime_decision then
    new.overtime_decided_by := auth.uid();
    new.overtime_decided_at := now();
    return new;
  end if;
  if (new.overtime_decision, new.overtime_minutes, new.overtime_reason, new.overtime_decided_by, new.overtime_decided_at)
    is distinct from
    (old.overtime_decision, old.overtime_minutes, old.overtime_reason, old.overtime_decided_by, old.overtime_decided_at) then
    raise exception 'Use the request actions to decide overtime.' using errcode = '42501';
  end if;
  if (new.status, new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out, new.ends_next_day, new.work_date, new.employee_id, new.archived_at)
     is distinct from (old.status, old.morning_in, old.morning_out, old.afternoon_in, old.afternoon_out, old.ends_next_day, old.work_date, old.employee_id, old.archived_at) then
    new.overtime_decision := null;
    new.overtime_minutes := null;
    new.overtime_reason := null;
    new.overtime_decided_by := null;
    new.overtime_decided_at := null;
  end if;
  return new;
end;
$function$;
