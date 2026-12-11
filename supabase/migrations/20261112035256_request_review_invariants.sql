-- The review gate must see the same period that will be reviewed.
create or replace function public.cutoff_dates_fixed_after_open()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if (old.status <> 'open' or new.status <> 'open')
     and (new.period_start, new.period_end, new.pay_day, new.pay_month, new.half)
       is distinct from (old.period_start, old.period_end, old.pay_day, old.pay_month, old.half) then
    raise exception 'Only an open cutoff''s dates can change.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- A rest-day result comes from rejecting day-off work. Editors can still
-- correct its note or enter work again from the Days sheet.
create function public.attendance_rest_day_result()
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
     and new.day_decision = 'rejected' and old.day_decision is null then
    return new;
  end if;
  raise exception 'Reject the day-off work request to restore a rest day.' using errcode = '42501';
end;
$$;

create trigger attendance_days_rest_day_result before insert or update on public.attendance_days
  for each row execute function public.attendance_rest_day_result();

-- A historical cutoff keeps its old overtime through approval or review.
-- Returning it to Open starts a new review using the attendance punches.
create function public.archive_legacy_overtime_on_reopen()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.overtime set archived_at = now()
  where archived_at is null and work_date between new.period_start and new.period_end;
  return new;
end;
$$;

create trigger cutoffs_archive_legacy_overtime_on_reopen after update on public.cutoffs
  for each row when (old.status <> 'open' and new.status = 'open')
  execute function public.archive_legacy_overtime_on_reopen();

-- A schedule or holiday edit can make new requests while a cutoff is in review.
create trigger cutoffs_waiting_requests_on_approval before update on public.cutoffs
  for each row when (old.status = 'in_review' and new.status = 'approved')
  execute function public.cutoff_requests_must_be_decided();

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
