-- Remember whether a decision approved work on a day off. A calendar edit
-- can change what is being approved without changing the attendance row.
begin;
lock table public.cutoffs in share row exclusive mode;

alter table public.attendance_days add column day_request_off boolean;

update public.attendance_days d
set day_request_off = case when d.day_decision = 'rejected' then d.status in ('rest_day', 'holiday')
  else d.status in ('present', 'half_day') and public.attendance_is_day_off(d.work_date, s.rest_days) end
from public.cutoffs c cross join public.payroll_settings s
where c.status = 'open' and c.archived_at is null and d.archived_at is null
  and d.work_date between c.period_start and c.period_end and d.day_decision is not null;

create or replace function public.attendance_day_request_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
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
        new.requested_time_in, new.requested_time_out, new.requested_excused)
       is distinct from
       (old.day_decision, old.day_request_off, old.day_decided_by, old.day_decided_at, old.requested_status,
        old.requested_time_in, old.requested_time_out, old.requested_excused) then
      raise exception 'Use the request actions to decide this day.' using errcode = '42501';
    end if;
    if (new.status, new.time_in, new.time_out, new.work_date, new.employee_id, new.archived_at)
       is not distinct from
       (old.status, old.time_in, old.time_out, old.work_date, old.employee_id, old.archived_at) then
      return new;
    end if;
  elsif new.day_decision is not null or new.day_request_off is not null or new.day_decided_by is not null or new.day_decided_at is not null
     or new.requested_status is not null or new.requested_time_in is not null
     or new.requested_time_out is not null or new.requested_excused is not null then
    raise exception 'Save the day before deciding its request.' using errcode = '42501';
  end if;

  new.day_decision := null;
  new.day_request_off := null;
  new.day_decided_by := null;
  new.day_decided_at := null;
  new.requested_status := null;
  new.requested_time_in := null;
  new.requested_time_out := null;
  new.requested_excused := null;
  return new;
end;
$$;

create or replace function public.attendance_edit_or_decide()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  if current_user = 'postgres' and public.has_permission('payroll', 'approve')
     and (new.day_decision, new.day_request_off, new.late_decision, new.undertime_decision, new.overtime_decision)
       is distinct from (old.day_decision, old.day_request_off, old.late_decision, old.undertime_decision, old.overtime_decision) then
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

create or replace function public.attendance_rest_day_result()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.status <> 'rest_day' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'rest_day' and (new.work_date, new.employee_id) = (old.work_date, old.employee_id) then
    return new;
  end if;
  if tg_op = 'INSERT' and exists (
    select 1 from public.attendance_days d where d.id = new.id and d.status = 'rest_day'
      and (d.work_date, d.employee_id) = (new.work_date, new.employee_id)
  ) then
    return new;
  end if;
  if tg_op = 'UPDATE' and current_user = 'postgres' and public.has_permission('payroll', 'approve')
     and new.day_decision = 'rejected' and new.day_request_off then
    return new;
  end if;
  raise exception 'Reject the day-off work request to restore a rest day.' using errcode = '42501';
end;
$$;

drop function public.decide_day_request(uuid, uuid, timestamptz, text, public.attendance_status);
create function public.decide_day_request(
  p_day_id uuid, p_cutoff_id uuid, p_updated_at timestamptz, p_decision text,
  p_replacement public.attendance_status default null, p_day_off_work boolean default null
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
        time_in = case when day.requested_status is not null then day.requested_time_in else day.time_in end,
        time_out = case when day.requested_status is not null then day.requested_time_out else day.time_out end,
        excused = coalesce(day.requested_excused, day.excused),
        day_decision = null, day_request_off = null,
        requested_status = null, requested_time_in = null, requested_time_out = null, requested_excused = null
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
    end if;
    update public.attendance_days
    set status = p_replacement,
        time_in = case when p_replacement in ('present', 'half_day') then day.time_in end,
        time_out = case when p_replacement in ('present', 'half_day') then day.time_out end,
        excused = day.excused and p_replacement in ('present', 'half_day'),
        day_decision = 'rejected', day_request_off = day_off_work,
        requested_status = day.status, requested_time_in = day.time_in,
        requested_time_out = day.time_out, requested_excused = day.excused
    where id = day.id;
  else
    update public.attendance_days set day_decision = 'approved', day_request_off = day_off_work,
      requested_status = null, requested_time_in = null, requested_time_out = null, requested_excused = null
    where id = day.id;
  end if;
end;
$$;
revoke execute on function public.decide_day_request(uuid, uuid, timestamptz, text, public.attendance_status, boolean) from public, anon;
grant execute on function public.decide_day_request(uuid, uuid, timestamptz, text, public.attendance_status, boolean) to authenticated;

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
  ), requests as (
    select employee_id, waiting from day_counts where waiting > 0
    union all
    select a.employee_id, 1 from cutoff c join public.cash_advances a on a.cutoff_id = c.id
    where a.archived_at is null and a.decision is null
  )
  select employee_id, sum(waiting)::integer from requests group by employee_id;
$$;

commit;
