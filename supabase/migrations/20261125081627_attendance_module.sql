-- The Attendance module (ACC-5, field staff spec D1 to D5, D22, S4, S5).
-- Attendance View, Create, Edit, Archive and Approve now decide attendance work.
-- Payroll View still reads attendance days (D3). Bale stays Payroll (S5).

-- Attendance has no Export.
alter table public.role_permissions add constraint role_permissions_no_attendance_export
  check (not (module = 'attendance' and action = 'export'));
alter table public.permission_grants add constraint permission_grants_no_attendance_export
  check (not (module = 'attendance' and action = 'export'));

-- Every role and admin keeps the attendance access it has (D5).
insert into public.role_permissions (role_id, module, action)
select role_id, 'attendance', action from public.role_permissions
where module = 'payroll' and action in ('view', 'create', 'edit', 'delete', 'approve')
on conflict do nothing;

insert into public.permission_grants (user_id, module, action, expires_at, granted_by)
select user_id, 'attendance', action, expires_at, granted_by from public.permission_grants
where module = 'payroll' and action in ('view', 'create', 'edit', 'delete', 'approve') and archived_at is null;

-- The attendance clerks get the full module (D4).
insert into public.role_permissions (role_id, module, action)
select r.id, 'attendance', a.action
from public.roles r
cross join (values ('view'::public.app_action), ('create'), ('edit'), ('delete'), ('approve')) a(action)
where r.id in ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004')
on conflict do nothing;

-- Attendance days.
drop policy "view with payroll.view" on public.attendance_days;
drop policy "add with payroll.create" on public.attendance_days;
drop policy "change with payroll.edit or archive" on public.attendance_days;
create policy "view with attendance.view or payroll.view" on public.attendance_days for select to authenticated
  using ((select public.has_permission('attendance', 'view')) or (select public.has_permission('payroll', 'view')));
create policy "add with attendance.create" on public.attendance_days for insert to authenticated
  with check ((select public.has_permission('attendance', 'create')) and entered_by = auth.uid());
create policy "change with attendance.edit or archive" on public.attendance_days for update to authenticated
  using ((select public.has_permission('attendance', 'edit')) or (select public.has_permission('attendance', 'delete')));

-- The legacy overtime table follows the same mapping.
drop policy "view with payroll.view" on public.overtime;
drop policy "add with payroll.create" on public.overtime;
drop policy "change with payroll.edit or approve" on public.overtime;
create policy "view with attendance.view or payroll.view" on public.overtime for select to authenticated
  using ((select public.has_permission('attendance', 'view')) or (select public.has_permission('payroll', 'view')));
create policy "add with attendance.create" on public.overtime for insert to authenticated
  with check ((select public.has_permission('attendance', 'create')) and requested_by = auth.uid());
create policy "change with attendance.edit or approve" on public.overtime for update to authenticated
  using ((select public.has_permission('attendance', 'edit')) or (select public.has_permission('attendance', 'approve')));

drop policy "Payroll View reads terminal punches" on public.terminal_punches;
create policy "view with attendance.view" on public.terminal_punches for select to authenticated
  using ((select public.has_permission('attendance', 'view')));

-- What the Attendance pages read (D22). Writing them stays as it was.
drop policy "view with payroll.view" on public.cutoffs;
create policy "view with payroll.view or attendance.view" on public.cutoffs for select to authenticated
  using ((select public.has_permission('payroll', 'view')) or (select public.has_permission('attendance', 'view')));
drop policy "view with payroll.view" on public.holidays;
create policy "view with payroll.view or attendance.view" on public.holidays for select to authenticated
  using ((select public.has_permission('payroll', 'view')) or (select public.has_permission('attendance', 'view')));
drop policy "view with payroll.view" on public.payroll_settings;
create policy "view with payroll.view or attendance.view" on public.payroll_settings for select to authenticated
  using ((select public.has_permission('payroll', 'view')) or (select public.has_permission('attendance', 'view')));
drop policy "view with employees.view" on public.employees;
create policy "view with employees.view" on public.employees for select to authenticated
  using ((select public.has_permission('employees', 'view')) or (select public.has_permission('payroll', 'view'))
    or (select public.has_permission('attendance', 'view')));
drop policy "view with employees.view" on public.departments;
create policy "view with employees.view" on public.departments for select to authenticated
  using ((select public.has_permission('employees', 'view')) or (select public.has_permission('payroll', 'view'))
    or (select public.has_permission('attendance', 'view')));
drop policy "view with employees.view" on public.job_designations;
create policy "view with employees.view" on public.job_designations for select to authenticated
  using ((select public.has_permission('employees', 'view')) or (select public.has_permission('payroll', 'view'))
    or (select public.has_permission('attendance', 'view')));

-- The sheet's leave days left (PAY-9). Read as the owner, so an Attendance-only
-- admin sees a set entitlement without reading the Leave table.
create or replace function public.leave_balances(p_employee uuid, p_year integer)
 returns table(kind public.leave_kind, allowed numeric, source text, note text, used integer)
 language sql
 stable security definer
 set search_path to ''
as $function$
  select b.kind, b.allowed, b.source, b.note, b.used
  from public.leave_balances_for_year(p_year) b
  where b.employee_id = p_employee
    and (public.has_permission('payroll', 'view') or public.has_permission('attendance', 'view'));
$function$;

-- Edits, archives and decisions on attendance days need Attendance grants.
CREATE OR REPLACE FUNCTION public.attendance_edit_or_decide()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  if current_user = 'postgres' and public.has_permission('attendance', 'approve')
     and (new.day_decision, new.day_request_off, new.late_decision, new.undertime_decision, new.overtime_decision)
       is distinct from (old.day_decision, old.day_request_off, old.late_decision, old.undertime_decision, old.overtime_decision) then
    return new;
  end if;
  if (old.archived_at is null) <> (new.archived_at is null) and not public.has_permission('attendance', 'delete') then
    raise exception 'You don''t have permission to archive this.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at')
     and not public.has_permission('attendance', 'edit') then
    raise exception 'You don''t have permission to edit this.' using errcode = '42501';
  end if;
  return new;
end;
$function$
;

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
  if current_user = 'postgres' and public.has_permission('attendance', 'approve')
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
$function$
;

CREATE OR REPLACE FUNCTION public.attendance_rest_day_result()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
  if tg_op = 'UPDATE' and current_user = 'postgres' and public.has_permission('attendance', 'approve')
     and new.day_decision = 'rejected' and new.day_request_off then
    return new;
  end if;
  raise exception 'Reject the day-off work request to restore a rest day.' using errcode = '42501';
end;
$function$
;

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

  if current_user = 'postgres' and public.has_permission('attendance', 'approve') then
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
$function$
;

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
$function$
;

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
  if not public.has_permission('attendance', 'approve') then
    raise exception 'Deciding a request needs Attendance Approve.' using errcode = '42501';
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

CREATE OR REPLACE FUNCTION public.decide_time_request(p_day_id uuid, p_cutoff_id uuid, p_updated_at timestamp with time zone, p_kind text, p_decision text, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c public.cutoffs;
  d public.attendance_days;
  short record;
  existing text;
  reason text := nullif(btrim(p_reason), '');
begin
  if not public.has_permission('attendance', 'approve') then
    raise exception 'Deciding a request needs Attendance Approve.' using errcode = '42501';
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
$function$
;

CREATE OR REPLACE FUNCTION public.overtime_decisions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then
      raise exception 'New overtime starts as pending.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.status is distinct from old.status then
    if not public.has_permission('attendance', 'approve') then
      raise exception 'Approving overtime needs the Attendance Approve permission.' using errcode = '42501';
    end if;
    new.decided_by := auth.uid();
    new.decided_at := case when new.status = 'pending' then null else now() end;
  elsif old.status <> 'pending'
    and (new.minutes, new.work_date, new.reason, new.employee_id) is distinct from (old.minutes, old.work_date, old.reason, old.employee_id) then
    raise exception 'Decided overtime can''t be changed. Set it back to pending first.' using errcode = '42501';
  end if;
  return new;
end;
$function$
;

-- The trail, maternity days and statutory leave on the sheet read with Attendance View too.
CREATE OR REPLACE FUNCTION public.admin_names(p_ids uuid[])
 RETURNS TABLE(user_id uuid, display_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select a.user_id, a.display_name
  from public.admin_accounts a
  where a.user_id = any (p_ids)
    and (public.has_permission('payroll', 'view') or public.has_permission('attendance', 'view'));
$function$
;

CREATE OR REPLACE FUNCTION public.maternity_periods_between(p_from date, p_to date)
 RETURNS TABLE(employee_id uuid, starts_on date, ends_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.employee_id, m.starts_on, m.starts_on + m.days - 1
  from public.maternity_leave_periods m
  where (public.has_permission('payroll', 'view') or public.has_permission('attendance', 'view')) and m.archived_at is null
    and m.starts_on <= p_to and p_from <= m.starts_on + m.days - 1;
$function$
;

CREATE OR REPLACE FUNCTION public.statutory_leave_open(p_employee uuid, p_from date, p_to date)
 RETURNS TABLE(work_date date, status attendance_status, days_left integer, reason text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select g.day::date, k.status, c.days_left, c.reason
  from generate_series(p_from, p_to, interval '1 day') g(day)
  cross join (values ('paternity_leave'::public.attendance_status), ('solo_parent_leave'), ('vawc_leave'), ('special_leave_women'), ('maternity_leave_allocation')) k(status)
  left join public.employee_personal_details pd on pd.employee_id = p_employee
  cross join lateral public.statutory_leave_check(p_employee, g.day::date, k.status, null) c
  where (public.has_permission('payroll', 'view') or public.has_permission('attendance', 'view')) and p_to - p_from <= 31
    and case k.status
      when 'paternity_leave' then pd.sex = 'male' and pd.civil_status = 'married'
      when 'solo_parent_leave' then coalesce(pd.solo_parent, false)
      when 'maternity_leave_allocation' then exists (
        select 1 from public.deliveries d where d.employee_id = p_employee and d.archived_at is null
          and not exists (select 1 from public.maternity_leave_periods m
            where m.employee_id = p_employee and m.archived_at is null
              and d.delivered_on between m.starts_on and m.starts_on + m.days - 1))
      else pd.sex = 'female'
    end;
$function$
;

