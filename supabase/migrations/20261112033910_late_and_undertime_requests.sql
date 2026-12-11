-- ATT-5, ATT-9, PAY-13: late and undertime are decided independently.
begin;
lock table public.cutoffs in share row exclusive mode;
do $$
begin
  if exists (select 1 from public.cutoffs where status = 'in_review' and archived_at is null) then
    raise exception 'Send cutoffs in review back to Open before changing attendance approvals.';
  end if;
end;
$$;

alter table public.attendance_days
  add column late_decision text check (late_decision in ('waived', 'with_deduction', 'not_approved')),
  add column late_reason text,
  add column late_decided_by uuid references auth.users (id),
  add column late_decided_at timestamptz,
  add column undertime_reason text,
  drop constraint attendance_days_undertime_decision_check,
  add check (undertime_decision in ('approved', 'waived', 'with_deduction', 'not_approved'));

drop trigger attendance_days_undertime_decision on public.attendance_days;
drop function public.attendance_undertime_decision();
drop function public.decide_undertime(uuid, text);

update public.attendance_days d set
  late_decision = case when d.excused then 'waived' end,
  late_reason = case when d.excused then d.note end,
  late_decided_by = case when d.excused then d.excused_by end,
  late_decided_at = case when d.excused then coalesce(d.excused_at, d.updated_at) end,
  undertime_decision = case when d.excused then 'waived' when d.undertime_decision = 'approved' then 'with_deduction'
    else d.undertime_decision end,
  undertime_reason = case when d.excused then d.note end,
  undertime_decided_by = case when d.excused then d.excused_by else d.undertime_decided_by end,
  undertime_decided_at = case when d.excused then coalesce(d.excused_at, d.updated_at) else d.undertime_decided_at end,
  excused = false
from public.cutoffs c where c.status = 'open' and c.archived_at is null
  and d.archived_at is null and d.work_date between c.period_start and c.period_end
  and (d.excused or d.undertime_decision = 'approved');

-- The app uses the hours and minutes of each clock value, ignoring seconds.
create function public.attendance_clock_minutes(p_time time)
returns integer language sql immutable strict set search_path = ''
as $$
  select floor(extract(epoch from p_time) / 60)::integer;
$$;

create function public.attendance_short_minutes(d public.attendance_days, s public.payroll_settings)
returns table (late integer, undertime integer)
language sql stable set search_path = ''
as $$
  select case when d.status = 'present'
    and public.attendance_clock_minutes(d.time_in) > public.attendance_clock_minutes(s.work_start) + s.grace_minutes
    then public.attendance_clock_minutes(d.time_in) - public.attendance_clock_minutes(s.work_start) else 0 end,
    case when d.status = 'present'
      and public.attendance_clock_minutes(d.time_out) < public.attendance_clock_minutes(s.work_end)
    then public.attendance_clock_minutes(s.work_end) - public.attendance_clock_minutes(d.time_out) else 0 end;
$$;

create or replace function public.attendance_edit_or_decide()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  if current_user = 'postgres' and public.has_permission('payroll', 'approve')
     and (new.day_decision, new.late_decision, new.undertime_decision)
       is distinct from (old.day_decision, old.late_decision, old.undertime_decision) then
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

create function public.attendance_time_request_guard()
returns trigger language plpgsql set search_path = ''
as $$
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

  if (new.status, new.time_in, new.time_out, new.work_date, new.employee_id, new.archived_at)
     is distinct from (old.status, old.time_in, old.time_out, old.work_date, old.employee_id, old.archived_at) then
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
$$;

create trigger attendance_days_verify_time_requests before insert or update on public.attendance_days
  for each row execute function public.attendance_time_request_guard();

create function public.decide_time_request(p_day_id uuid, p_cutoff_id uuid, p_updated_at timestamptz,
  p_kind text, p_decision text, p_reason text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  c public.cutoffs;
  d public.attendance_days;
  short record;
  existing text;
  reason text := nullif(btrim(p_reason), '');
begin
  if not public.has_permission('payroll', 'approve') then
    raise exception 'Deciding a request needs Payroll Approve.' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('late', 'undertime') or
     p_decision is null or p_decision not in ('waived', 'with_deduction', 'not_approved', 'undo') then
    raise exception 'Choose a decision.' using errcode = '23514';
  end if;
  if p_decision = 'waived' and (reason is null or char_length(reason) > 300) then
    raise exception 'Give a reason of up to 300 characters.' using errcode = '23514';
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

  existing := case when p_kind = 'late' then d.late_decision else d.undertime_decision end;
  select m.* into short from public.payroll_settings s cross join lateral public.attendance_short_minutes(d, s) m;
  if (existing is null) <> (p_decision <> 'undo') or
     (p_decision <> 'undo' and coalesce(case when p_kind = 'late' then short.late else short.undertime end, 0) = 0) then
    raise exception 'This request has changed. Reload the sheet and try again.' using errcode = '23514';
  end if;

  if p_kind = 'late' then
    update public.attendance_days set late_decision = nullif(p_decision, 'undo'),
      late_reason = case when p_decision = 'waived' then reason end where id = d.id;
  else
    update public.attendance_days set undertime_decision = nullif(p_decision, 'undo'),
      undertime_reason = case when p_decision = 'waived' then reason end where id = d.id;
  end if;
end;
$$;

revoke execute on function public.decide_time_request(uuid, uuid, timestamptz, text, text, text) from public, anon;
grant execute on function public.decide_time_request(uuid, uuid, timestamptz, text, text, text) to authenticated;

create or replace function public.waiting_requests(p_cutoff_id uuid)
returns table (employee_id uuid, waiting integer)
language sql set search_path = ''
as $$
  with cutoff as (
    select id, period_start, period_end from public.cutoffs
    where id = p_cutoff_id and status in ('open', 'in_review') and archived_at is null
  ), day_counts as (
    select d.employee_id,
      (d.day_decision is null and d.status in ('half_day', 'absent', 'leave', 'sick_leave'))::integer
      + (coalesce(m.late, 0) > 0 and d.late_decision is null)::integer
      + (coalesce(m.undertime, 0) > 0 and d.undertime_decision is null)::integer as waiting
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
commit;
