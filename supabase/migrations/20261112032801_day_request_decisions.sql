-- ATT-6, ATT-9: existing days have no decision and wait when their cutoff is Open.
begin;
lock table public.cutoffs in share row exclusive mode;

do $$
begin
  if exists (select 1 from public.cutoffs where status = 'in_review' and archived_at is null) then
    raise exception 'Send cutoffs in review back to Open before adding request approvals.';
  end if;
end;
$$;

alter table public.attendance_days
  add column day_decision text check (day_decision in ('approved', 'rejected')),
  add column day_decided_by uuid references auth.users (id),
  add column day_decided_at timestamptz,
  add column requested_status public.attendance_status,
  add column requested_time_in time,
  add column requested_time_out time,
  add column requested_excused boolean;

create function public.attendance_day_request_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and current_user = 'postgres' and
     new.day_decision is distinct from old.day_decision then
    new.day_decided_by := auth.uid();
    new.day_decided_at := now();
    new.entered_by := old.entered_by;
    new.entered_at := old.entered_at;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if (new.day_decision, new.day_decided_by, new.day_decided_at, new.requested_status,
        new.requested_time_in, new.requested_time_out, new.requested_excused)
       is distinct from
       (old.day_decision, old.day_decided_by, old.day_decided_at, old.requested_status,
        old.requested_time_in, old.requested_time_out, old.requested_excused) then
      raise exception 'Use the request actions to decide this day.' using errcode = '42501';
    end if;
    if (new.status, new.time_in, new.time_out, new.work_date, new.employee_id, new.archived_at)
       is not distinct from
       (old.status, old.time_in, old.time_out, old.work_date, old.employee_id, old.archived_at) then
      return new;
    end if;
  elsif new.day_decision is not null or new.day_decided_by is not null or new.day_decided_at is not null
     or new.requested_status is not null or new.requested_time_in is not null
     or new.requested_time_out is not null or new.requested_excused is not null then
    raise exception 'Save the day before deciding its request.' using errcode = '42501';
  end if;

  new.day_decision := null;
  new.day_decided_by := null;
  new.day_decided_at := null;
  new.requested_status := null;
  new.requested_time_in := null;
  new.requested_time_out := null;
  new.requested_excused := null;
  return new;
end;
$$;

-- Run after the attendance trail so a decision doesn't replace the entry author.
create trigger attendance_days_verify_request before insert or update on public.attendance_days
  for each row execute function public.attendance_day_request_guard();

create function public.decide_day_request(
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

  if day.day_decision is not null or day.status not in ('half_day', 'absent', 'leave', 'sick_leave')
     or p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'This request is no longer waiting. Reload the sheet.' using errcode = '23514';
  end if;

  if p_decision = 'rejected' then
    if p_replacement is null or p_replacement not in ('present', 'half_day', 'absent') then
      raise exception 'Choose Present, Half day or Absent.' using errcode = '23514';
    end if;
    update public.attendance_days
    set status = p_replacement,
        time_in = case when p_replacement <> 'absent' then day.time_in end,
        time_out = case when p_replacement <> 'absent' then day.time_out end,
        excused = day.excused and p_replacement <> 'absent',
        day_decision = 'rejected',
        requested_status = day.status, requested_time_in = day.time_in,
        requested_time_out = day.time_out, requested_excused = day.excused
    where id = day.id;
  else
    update public.attendance_days set day_decision = 'approved' where id = day.id;
  end if;
end;
$$;

revoke execute on function public.decide_day_request(uuid, uuid, timestamptz, text, public.attendance_status) from public, anon;
grant execute on function public.decide_day_request(uuid, uuid, timestamptz, text, public.attendance_status) to authenticated;
commit;
