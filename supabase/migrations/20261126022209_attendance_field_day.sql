-- A field day (ATT-6, PAY-13): a day typed for field staff has one time in and
-- one time out, with no meal break. Its time in is morning_in and its time out
-- afternoon_out. It has no late, and its undertime is the time short of the
-- schedule's paid minutes (half of them on a half day). The flag is set on
-- insert from the employee's designation and never changes after (D15), so a
-- designation change or a change to the mark leaves saved days alone.

alter table public.attendance_days add column field_day boolean not null default false;

-- An upsert of a saved day runs the insert trigger first, so the saved row's
-- flag wins over the designation's (as attendance_rest_day_result does).
create function public.attendance_days_field_day()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.field_day := old.field_day;
  else
    new.field_day := coalesce(
      (select d.field_day from public.attendance_days d where d.id = new.id),
      (select j.field_staff from public.employees e join public.job_designations j on j.id = e.job_designation_id
       where e.id = new.employee_id),
      false);
  end if;
  return new;
end;
$$;
revoke execute on function public.attendance_days_field_day() from public, anon, authenticated;

-- Named to run before attendance_days_a_not_own and attendance_days_aa_sessions.
create trigger attendance_days_a_field_day before insert or update on public.attendance_days
  for each row execute function public.attendance_days_field_day();

-- No middle times, and no office session windows: any time in on the date. The
-- time out is after the time in, or with Next day at or before it (and 07:00,
-- by attendance_days_next_day).
alter table public.attendance_days add constraint attendance_days_field_day
  check (not field_day or (morning_out is null and afternoon_in is null
    and (morning_in is null or afternoon_out is null
      or case when ends_next_day then afternoon_out <= morning_in else afternoon_out > morning_in end)));

-- A field half day has a time in and a time out, so it isn't refused as two sessions.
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
  elsif new.status = 'half_day' and m > 0 and a > 0 and not new.field_day then
    raise exception 'A half day has one session. Clear the other session''s times or pick Present.' using errcode = '23514';
  end if;
  if new.afternoon_out is null and new.requested_status is null then
    new.ends_next_day := false;
  end if;
  return new;
end;
$$;

-- A field day is whole with its two times (ATT-8).
create or replace function public.attendance_check_only_missing_time()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.checked_at is distinct from old.checked_at and new.checked_at is not null
     and (new.status <> 'present'
       or num_nonnulls(new.morning_in, new.morning_out, new.afternoon_in, new.afternoon_out) = case when new.field_day then 2 else 4 end) then
    raise exception 'Only a Present day missing a time can be marked checked.' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Matches sessionMinutes in src/lib/attendance.ts. A field day missing a time has none.
create or replace function public.attendance_short_minutes(d public.attendance_days, s public.payroll_settings)
returns table(late integer, undertime integer) language sql stable set search_path = ''
as $$
  with clock as (
    select public.attendance_clock_minutes(d.morning_in) as mi, public.attendance_clock_minutes(d.morning_out) as mo,
           public.attendance_clock_minutes(d.afternoon_in) as ai,
           public.attendance_clock_minutes(d.afternoon_out) + case when d.ends_next_day then 1440 else 0 end as ao,
           public.attendance_clock_minutes(s.work_start) as ms, public.attendance_clock_minutes(s.morning_end) as me,
           public.attendance_clock_minutes(s.afternoon_start) as afs, public.attendance_clock_minutes(s.work_end) as ae
  ), field as (
    -- The paid minutes (paidMinutes), half of them on a half day.
    select ((me - ms) + (ae - afs)
      - (public.attendance_clock_minutes(s.morning_break_end) - public.attendance_clock_minutes(s.morning_break_start))
      - (public.attendance_clock_minutes(s.afternoon_break_end) - public.attendance_clock_minutes(s.afternoon_break_start)))
      / case when d.status = 'half_day' then 2 else 1 end as expected
    from clock
  )
  select case when d.status not in ('present', 'half_day') or d.field_day then 0 else
           coalesce(case when mi > ms + s.grace_minutes then mi - ms - public.attendance_break_minutes(ms, mi, s) end, 0)
         + coalesce(case when ai > afs + s.grace_minutes then ai - afs - public.attendance_break_minutes(afs, ai, s) end, 0) end,
         case when d.status not in ('present', 'half_day') then 0
           when d.field_day then greatest(0, expected - coalesce(ao - mi, expected))
           else
           coalesce(case when mo < me then me - mo - public.attendance_break_minutes(mo, me, s) end, 0)
         + coalesce(case when ao < ae then ae - ao - public.attendance_break_minutes(ao, ae, s) end, 0) end
  from clock, field;
$$;

-- Fill in present days gives field staff a Present field day from 07:30 to
-- 15:30 (D17); the attendance clerk corrects it to the real trip.
create or replace function public.fill_present_days(p_days date[])
returns table(added integer, skipped integer) language sql set search_path = ''
as $$
  with open_days as (
    select e.id as employee_id, d.day, coalesce(j.field_staff, false) as field
    from public.employees e
    left join public.job_designations j on j.id = e.job_designation_id
    cross join unnest(p_days) as d(day)
    where e.archived_at is null
      and (e.status = 'active' or e.status = 'separated' and d.day <= e.separated_on)
      and (e.hire_date is null or d.day >= e.hire_date)
      and not exists (
        select 1 from public.attendance_days a
        where a.employee_id = e.id and a.work_date = d.day and a.archived_at is null
      )
  ), written as (
    insert into public.attendance_days (employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, source)
    select o.employee_id, o.day, 'present',
      case when o.field then '07:30'::time else s.work_start end,
      case when not o.field then s.morning_end end,
      case when not o.field then s.afternoon_start end,
      case when o.field then '15:30'::time else s.work_end end,
      'manual'
    from open_days o
    cross join public.payroll_settings s
    where o.employee_id is distinct from public.own_employee_id()
    returning 1
  )
  select (select count(*)::integer from written),
    (select count(*)::integer from open_days where employee_id = public.own_employee_id());
$$;
