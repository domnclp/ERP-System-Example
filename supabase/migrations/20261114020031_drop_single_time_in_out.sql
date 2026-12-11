-- Drop the single time in and out (attendance-sessions ticket 07): every rule
-- now reads the morning and afternoon times. Overtime comes from the day's last
-- time out, past the afternoon's end. A request's original times are kept per
-- session, so Undo puts the sessions back.

alter table public.attendance_days
  add column requested_morning_in time,
  add column requested_morning_out time,
  add column requested_afternoon_in time,
  add column requested_afternoon_out time;
update public.attendance_days set
  requested_morning_in = case when public.attendance_split_kind(requested_status, requested_time_in, requested_time_out, s) in ('morning', 'both') then requested_time_in end,
  requested_morning_out = case public.attendance_split_kind(requested_status, requested_time_in, requested_time_out, s) when 'morning' then requested_time_out when 'both' then s.morning_end end,
  requested_afternoon_in = case public.attendance_split_kind(requested_status, requested_time_in, requested_time_out, s) when 'afternoon' then requested_time_in when 'both' then s.afternoon_start end,
  requested_afternoon_out = case when public.attendance_split_kind(requested_status, requested_time_in, requested_time_out, s) in ('afternoon', 'both') then requested_time_out end
from public.payroll_settings s
where requested_status in ('present', 'half_day') and num_nonnulls(requested_time_in, requested_time_out) > 0;

CREATE OR REPLACE FUNCTION public.attendance_check_only_missing_time()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.checked_at is distinct from old.checked_at and new.checked_at is not null
     and (new.status <> 'present' or num_nonnulls(new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out) = 4) then
    raise exception 'Only a Present day missing a time can be marked checked.' using errcode = '23514';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.attendance_checked_mark()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    new.checked_by := null;
    new.checked_at := null;
  elsif (new.status, new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out, new.work_date, new.employee_id)
        is distinct from (old.status, old.morning_in, old.morning_out, old.afternoon_in, old.afternoon_out, old.work_date, old.employee_id) then
    new.checked_by := null;
    new.checked_at := null;
  elsif (new.checked_at is null) <> (old.checked_at is null) then
    -- Who and when come from the server, never the page.
    new.checked_by := case when new.checked_at is null then null else auth.uid() end;
    new.checked_at := case when new.checked_at is null then null else now() end;
  else
    new.checked_by := old.checked_by;
    new.checked_at := old.checked_at;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.attendance_day_request_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and current_user = 'postgres' and
     (new.day_decision, new.day_request_off) is distinct from (old.day_decision, old.day_request_off) then
    new.day_decided_by := auth.uid();
    new.day_decided_at := now();
    new.entered_by := old.entered_by;
    new.entered_at := old.entered_at;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if (new.day_decision, new.day_request_off, new.day_decided_by, new.day_decided_at, new.requested_status,
        new.requested_morning_in, new.requested_morning_out, new.requested_afternoon_in, new.requested_afternoon_out, new.requested_excused)
       is distinct from
       (old.day_decision, old.day_request_off, old.day_decided_by, old.day_decided_at, old.requested_status,
        old.requested_morning_in, old.requested_morning_out, old.requested_afternoon_in, old.requested_afternoon_out, old.requested_excused) then
      raise exception 'Use the request actions to decide this day.' using errcode = '42501';
    end if;
    if (new.status, new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out, new.work_date, new.employee_id, new.archived_at)
       is not distinct from
       (old.status, old.morning_in, old.morning_out, old.afternoon_in, old.afternoon_out, old.work_date, old.employee_id, old.archived_at) then
      return new;
    end if;
  elsif new.day_decision is not null or new.day_request_off is not null or new.day_decided_by is not null or new.day_decided_at is not null
     or new.requested_status is not null or num_nonnulls(new.requested_morning_in, new.requested_morning_out, new.requested_afternoon_in, new.requested_afternoon_out) > 0
     or new.requested_excused is not null then
    raise exception 'Save the day before deciding its request.' using errcode = '42501';
  end if;

  new.day_decision := null;
  new.day_request_off := null;
  new.day_decided_by := null;
  new.day_decided_at := null;
  new.requested_status := null;
  new.requested_morning_in := null;
  new.requested_morning_out := null;
  new.requested_afternoon_in := null;
  new.requested_afternoon_out := null;
  new.requested_excused := null;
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
  if (new.status, new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out, new.work_date, new.employee_id, new.archived_at)
     is distinct from (old.status, old.morning_in, old.morning_out, old.afternoon_in, old.afternoon_out, old.work_date, old.employee_id, old.archived_at) then
    new.overtime_decision := null;
    new.overtime_minutes := null;
    new.overtime_reason := null;
    new.overtime_decided_by := null;
    new.overtime_decided_at := null;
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

  if (new.status, new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out, new.work_date, new.employee_id, new.archived_at)
     is distinct from (old.status, old.morning_in, old.morning_out, old.afternoon_in, old.afternoon_out, old.work_date, old.employee_id, old.archived_at) then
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

  if (new.status, new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out) is distinct from (old.status, old.morning_in, old.morning_out, old.afternoon_in, old.afternoon_out) then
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
  short_minutes integer;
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
  max_minutes := public.attendance_overtime_minutes(d.status, coalesce(d.afternoon_out, d.morning_out), s.work_end);
  select m.undertime into short_minutes from public.attendance_short_minutes(d, s) m;
  if p_decision = 'approved' and short_minutes > 0 then
    raise exception 'Overtime cannot be approved on a day with undertime.' using errcode = '23514';
  end if;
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
     or (not day_off_work and day.status not in ('half_day', 'absent', 'leave', 'sick_leave'))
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
        and (d.status in ('half_day', 'absent', 'leave', 'sick_leave') or kind.day_off_work))::integer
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
$function$;

-- The status from the sessions; nothing to keep in step any more.
create or replace function public.attendance_days_from_sessions()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  m integer := num_nonnulls(new.morning_in, new.morning_out);
  a integer := num_nonnulls(new.afternoon_in, new.afternoon_out);
begin
  if new.status not in ('present', 'half_day') then
    new.morning_in := null; new.morning_out := null; new.afternoon_in := null; new.afternoon_out := null;
  elsif m + a > 0 then
    new.status := case when (m = 2 and a = 0) or (a = 2 and m = 0) then 'half_day' else 'present' end;
  end if;
  return new;
end;
$$;

-- Fill in as present: both sessions at the scheduled hours.
drop function public.fill_present_days(date[], time, time);
create function public.fill_present_days(p_days date[])
returns integer
language sql set search_path = ''
as $$
  with added as (
    insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source)
    select e.id, d.day, 'present', s.work_start, s.morning_end, s.afternoon_start, s.work_end, 'manual'
    from public.employees e
    cross join public.payroll_settings s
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


drop function public.attendance_split_kind(public.attendance_status, time, time, public.payroll_settings);

alter table public.attendance_days
  drop column time_in,
  drop column time_out,
  drop column requested_time_in,
  drop column requested_time_out,
  add constraint attendance_days_times_when_worked check (
    status in ('present', 'half_day') or num_nonnulls(morning_in, morning_out, afternoon_in, afternoon_out) = 0);
