-- PAY-11 and ATT-8/9: overtime comes from time out, and work on a day off needs a decision.
begin;
lock table public.cutoffs in share row exclusive mode;
do $$
begin
  if exists (select 1 from public.cutoffs where status = 'in_review' and archived_at is null) then
    raise exception 'Send cutoffs in review back to Open before changing overtime and day-off approvals.';
  end if;
end;
$$;

alter type public.attendance_status add value 'rest_day';
alter table public.attendance_days
  add column overtime_decision text check (overtime_decision in ('approved', 'rejected')),
  add column overtime_minutes integer,
  add column overtime_reason text,
  add column overtime_decided_by uuid references auth.users (id),
  add column overtime_decided_at timestamptz;

update public.overtime o set archived_at = now()
from public.cutoffs c where c.status = 'open' and c.archived_at is null
  and o.archived_at is null and o.work_date between c.period_start and c.period_end;
revoke insert, update on public.overtime from authenticated;

create function public.attendance_is_day_off(p_date date, p_rest_days smallint[])
returns boolean language sql stable set search_path = ''
as $$
  select extract(dow from p_date)::smallint = any(coalesce(p_rest_days, '{}'))
    or exists (select 1 from public.holidays where holiday_date = p_date
      and archived_at is null and kind in ('regular', 'special_non_working'));
$$;

create function public.attendance_overtime_minutes(p_status public.attendance_status, p_out time, p_end time)
returns integer language sql immutable set search_path = ''
as $$
  select case when p_status = 'present' and m >= 60 then m / 30 * 30 else 0 end
  from (select public.attendance_clock_minutes(p_out) - public.attendance_clock_minutes(p_end) as m) worked;
$$;

create function public.attendance_overtime_request_guard()
returns trigger language plpgsql set search_path = ''
as $$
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
  if (new.status, new.time_in, new.time_out, new.work_date, new.employee_id, new.archived_at)
     is distinct from (old.status, old.time_in, old.time_out, old.work_date, old.employee_id, old.archived_at) then
    new.overtime_decision := null;
    new.overtime_minutes := null;
    new.overtime_reason := null;
    new.overtime_decided_by := null;
    new.overtime_decided_at := null;
  end if;
  return new;
end;
$$;

create trigger attendance_days_verify_overtime before insert or update on public.attendance_days
  for each row execute function public.attendance_overtime_request_guard();

create function public.decide_day_overtime(p_day_id uuid, p_cutoff_id uuid, p_updated_at timestamptz,
  p_decision text, p_minutes integer default null, p_reason text default null)
returns void language plpgsql security definer set search_path = ''
as $$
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
  max_minutes := public.attendance_overtime_minutes(d.status, d.time_out, s.work_end);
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
$$;

revoke execute on function public.decide_day_overtime(uuid, uuid, timestamptz, text, integer, text) from public, anon;
grant execute on function public.decide_day_overtime(uuid, uuid, timestamptz, text, integer, text) to authenticated;

create or replace function public.attendance_edit_or_decide()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  if current_user = 'postgres' and public.has_permission('payroll', 'approve')
     and (new.day_decision, new.late_decision, new.undertime_decision, new.overtime_decision)
       is distinct from (old.day_decision, old.late_decision, old.undertime_decision, old.overtime_decision) then
    return new;
  end if;
  if (old.archived_at is null) <> (new.archived_at is null) and not public.has_permission('payroll', 'delete') then
    raise exception 'You don''t have permission to archive this.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at')
     and not public.has_permission('payroll', 'edit') then
    raise exception 'You don''t have permission to edit this.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.decide_day_request(
  p_day_id uuid, p_cutoff_id uuid, p_updated_at timestamptz, p_decision text,
  p_replacement public.attendance_status default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
    where id = p_cutoff_id and status = 'open' and archived_at is null for update;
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
        time_in = case when day.requested_status is not null then day.requested_time_in else day.time_in end,
        time_out = case when day.requested_status is not null then day.requested_time_out else day.time_out end,
        excused = coalesce(day.requested_excused, day.excused),
        day_decision = null,
        requested_status = null, requested_time_in = null, requested_time_out = null, requested_excused = null
    where id = day.id;
    return;
  end if;

  select coalesce(public.attendance_is_day_off(day.work_date, s.rest_days), false)
    into day_off_work from public.payroll_settings s;
  day_off_work := day.status in ('present', 'half_day') and coalesce(day_off_work, false);
  select exists (select 1 from public.holidays where holiday_date = day.work_date
    and kind = 'regular' and archived_at is null) into regular_holiday;

  if day.day_decision is not null or (not day_off_work and day.status not in ('half_day', 'absent', 'leave', 'sick_leave'))
     or p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'This request is no longer waiting. Reload the sheet.' using errcode = '23514';
  end if;

  if p_decision = 'rejected' then
    if day_off_work then
      p_replacement := case when regular_holiday then 'holiday' else 'rest_day' end::public.attendance_status;
    elsif p_replacement is null or p_replacement not in ('present', 'half_day', 'absent') then
      raise exception 'Choose Present, Half day or Absent.' using errcode = '23514';
    end if;
    update public.attendance_days
    set status = p_replacement,
        time_in = case when p_replacement in ('present', 'half_day') then day.time_in end,
        time_out = case when p_replacement in ('present', 'half_day') then day.time_out end,
        excused = day.excused and p_replacement in ('present', 'half_day'),
        day_decision = 'rejected',
        requested_status = day.status, requested_time_in = day.time_in,
        requested_time_out = day.time_out, requested_excused = day.excused
    where id = day.id;
  else
    update public.attendance_days set day_decision = 'approved' where id = day.id;
  end if;
end;
$$;

create or replace function public.waiting_requests(p_cutoff_id uuid)
returns table (employee_id uuid, waiting integer)
language sql set search_path = ''
as $$
  with cutoff as (
    select id, period_start, period_end from public.cutoffs
    where id = p_cutoff_id and status in ('open', 'in_review') and archived_at is null
  ), day_counts as (
    select d.employee_id,
      (d.day_decision is null and (
        d.status in ('half_day', 'absent', 'leave', 'sick_leave') or
        (d.status = 'present' and public.attendance_is_day_off(d.work_date, s.rest_days))))::integer
      + (coalesce(m.late, 0) > 0 and d.late_decision is null)::integer
      + (coalesce(m.undertime, 0) > 0 and d.undertime_decision is null)::integer
      + (public.attendance_overtime_minutes(d.status, d.time_out, s.work_end) > 0 and d.overtime_decision is null)::integer as waiting
    from cutoff c join public.attendance_days d on d.work_date between c.period_start and c.period_end
    left join public.payroll_settings s on true
    left join lateral public.attendance_short_minutes(d, s) m on true
    where d.archived_at is null
  ), requests as (
    select employee_id, waiting from day_counts where waiting > 0
    union all
    select a.employee_id, 1 from cutoff c join public.cash_advances a on a.cutoff_id = c.id
    where a.archived_at is null and a.decision is null
  )
  select employee_id, sum(waiting)::integer from requests group by employee_id;
$$;

create function public.attendance_check_only_missing_time()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.checked_at is distinct from old.checked_at and new.checked_at is not null
     and (new.status <> 'present' or (new.time_in is not null and new.time_out is not null)) then
    raise exception 'Only a Present day missing a time can be marked checked.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger attendance_days_check_only_missing_time before update on public.attendance_days
  for each row execute function public.attendance_check_only_missing_time();

commit;
