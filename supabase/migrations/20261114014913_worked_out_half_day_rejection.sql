-- Turning down a half day worked out from the session times (attendance-sessions
-- ticket 05): only Absent replaces it. Present would pay a full day without the
-- other session's times; entering them makes the day Present by itself.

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
    elsif day.status = 'half_day' and p_replacement <> 'absent'
      and num_nonnulls(day.morning_in, day.morning_out, day.afternoon_in, day.afternoon_out) > 0 then
      raise exception 'A half day from the times can only be turned down as Absent. To make it Present, enter the other session''s times.' using errcode = '23514';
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
$function$

;
