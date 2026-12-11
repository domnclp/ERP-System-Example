-- The separation reason and the last day of work (REC-5, final-pay ticket 02).
-- Both are set exactly when the status is Separated. No pay rule reads the
-- reason. Production has no separated employees; any other database gets
-- their latest entered day (else the hire date) and Resigned.

create type public.separation_reason as enum
  ('resigned', 'end_of_contract', 'dismissed', 'awol', 'laid_off', 'retired', 'deceased');

alter table public.employees
  add column separated_on date,
  add column separation_reason public.separation_reason;

update public.employees e set separation_reason = 'resigned',
  separated_on = coalesce(
    (select max(a.work_date) from public.attendance_days a where a.employee_id = e.id and a.archived_at is null),
    e.hire_date, (now() at time zone 'Asia/Manila')::date)
where e.status = 'separated';

alter table public.employees
  add constraint employees_separated_on_when_separated check ((status = 'separated') = (separated_on is not null)),
  add constraint employees_separation_reason_when_separated check ((status = 'separated') = (separation_reason is not null)),
  add constraint employees_separated_on_after_hire check (separated_on >= hire_date);

-- No attendance after the last day of work: the sheet, the import and the
-- terminal all write here. The terminal records the sentence as the punch's problem.
create function public.attendance_days_by_last_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.employees;
begin
  if new.archived_at is not null then
    return new;
  end if;
  select * into e from public.employees where id = new.employee_id;
  if new.work_date > e.separated_on then
    raise exception '%''s last day of work is %. Days after it can''t be entered.',
      e.first_name, to_char(e.separated_on, 'FMMonth FMDD')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger attendance_days_by_last_day before insert or update on public.attendance_days
  for each row execute function public.attendance_days_by_last_day();

-- A last day of work can't come before attendance already entered.
create function public.employees_last_day_after_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.separated_on is not null and new.separated_on is distinct from old.separated_on and exists (
    select 1 from public.attendance_days a
    where a.employee_id = new.id and a.archived_at is null and a.work_date > new.separated_on
  ) then
    raise exception '%''s last day of work is %. Remove the entries after it first.',
      new.first_name, to_char(new.separated_on, 'FMMonth FMDD')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employees_last_day_after_attendance before update of separated_on on public.employees
  for each row execute function public.employees_last_day_after_attendance();

-- A separated employee is expected to attend up to and including their last
-- day of work (decision 20): Fill in present days covers those days, and their
-- empty days wait as requests.
create or replace function public.fill_present_days(p_days date[])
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
      and (e.status = 'active' or e.status = 'separated' and d.day <= e.separated_on)
      and (e.hire_date is null or d.day >= e.hire_date)
      and not exists (
        select 1 from public.attendance_days a
        where a.employee_id = e.id and a.work_date = d.day and a.archived_at is null
      )
    returning 1
  )
  select count(*)::integer from added;
$$;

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

