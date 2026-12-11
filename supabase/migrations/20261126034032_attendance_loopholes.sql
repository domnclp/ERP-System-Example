-- Three gaps in the attendance rules (ACC-3, ATT-6).

-- 1. Only the Super Admin links an account to its employee record (ACC-3). The
-- app already limits it; without this, Users Edit could unlink its own account
-- and then enter its own attendance.
create function public.admin_accounts_employee_super_only()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  was uuid;
begin
  if tg_op = 'UPDATE' then
    was := old.employee_id;
  end if;
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated'
     and new.employee_id is distinct from was
     and not public.is_super_admin() then
    raise exception 'Only the Super Admin can change an account''s employee record.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.admin_accounts_employee_super_only() from public, anon, authenticated;

create trigger admin_accounts_employee_super_only before insert or update on public.admin_accounts
  for each row execute function public.admin_accounts_employee_super_only();

-- 2. Only the Super Admin decides the days of an employee who is also an admin
-- (ACC-3): the attendance clerks can't decide each other's days. The Super
-- Admin's own days are decided by another approver, so they're left out.
create or replace function public.attendance_days_not_own()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  own uuid;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  own := public.own_employee_id();
  if new.employee_id = own or (tg_op = 'UPDATE' and old.employee_id = own) then
    raise exception 'You can''t enter or decide your own attendance. Ask another admin with Attendance access.'
      using errcode = '42501';
  end if;
  if tg_op = 'UPDATE'
     and (new.day_decision, new.day_request_off, new.late_decision, new.undertime_decision, new.overtime_decision)
       is distinct from (old.day_decision, old.day_request_off, old.late_decision, old.undertime_decision, old.overtime_decision)
     and not public.is_super_admin()
     and exists (
       select 1 from public.admin_accounts a join public.roles r on r.id = a.role_id
       where a.employee_id = new.employee_id and a.archived_at is null and not r.is_super_admin
     ) then
    raise exception 'Only the Super Admin decides the attendance of an employee who is also an admin.'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

-- 3. A saved day keeps its field-day flag (D15), also when an import or upsert
-- writes the same employee and date with a new id. Without this, the insert half
-- of the upsert took the designation's flag and could fail the whole import.
create or replace function public.attendance_days_field_day()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.field_day := old.field_day;
  else
    new.field_day := coalesce(
      (select d.field_day from public.attendance_days d where d.id = new.id),
      (select d.field_day from public.attendance_days d
       where d.employee_id = new.employee_id and d.work_date = new.work_date and d.archived_at is null),
      (select j.field_staff from public.employees e join public.job_designations j on j.id = e.job_designation_id
       where e.id = new.employee_id),
      false);
  end if;
  return new;
end;
$$;

-- The import reads a saved day's flag first for the Next day tick. The rest is
-- unchanged from 20261126032900_field_staff_terminal_import.
create or replace function public.import_attendance_days(p_cutoff_id uuid, p_days jsonb)
 returns table(added integer, updated integer, skipped integer[], own integer[])
 language plpgsql
 set search_path to ''
as $function$
declare
  cutoff public.cutoffs%rowtype;
  own_id uuid := public.own_employee_id();
begin
  select * into cutoff from public.cutoffs
  where id = p_cutoff_id and archived_at is null and status = 'open';
  if not found then
    raise exception 'Choose an open cutoff to import attendance.' using errcode = '23514';
  end if;
  if jsonb_array_length(p_days) > 5000 or exists (
    select 1 from jsonb_to_recordset(p_days) as d(work_date date)
    where d.work_date is null or d.work_date not between cutoff.period_start and cutoff.period_end
  ) then
    raise exception 'Check that the import has at most 5,000 rows and every day is in the cutoff.' using errcode = '23514';
  end if;

  return query
    with days as materialized (
      select gen_random_uuid() as new_id, d.*, coalesce(a.field_day, j.field_staff, false) as field
      from jsonb_to_recordset(p_days) as d(
        line integer, employee_id uuid, work_date date,
        morning_in time, morning_out time, afternoon_in time, afternoon_out time
      )
      left join public.employees e on e.id = d.employee_id
      left join public.job_designations j on j.id = e.job_designation_id
      left join public.attendance_days a on a.employee_id = d.employee_id and a.work_date = d.work_date and a.archived_at is null
    ), written as (
      insert into public.attendance_days as current_day
        (id, employee_id, work_date, morning_in, morning_out, afternoon_in, afternoon_out, ends_next_day, status, source)
      select new_id, employee_id, work_date, morning_in, morning_out, afternoon_in, afternoon_out,
        coalesce(afternoon_out < case when field then morning_in else afternoon_in end, false), 'present', 'import'
      from days
      where employee_id is distinct from own_id
      order by employee_id, work_date
      on conflict (employee_id, work_date) where archived_at is null do update
      set morning_in = excluded.morning_in, morning_out = excluded.morning_out,
          afternoon_in = excluded.afternoon_in, afternoon_out = excluded.afternoon_out,
          ends_next_day = excluded.ends_next_day,
          status = excluded.status
      where current_day.source = 'import'
      returning id, employee_id, work_date
    )
    select count(*) filter (where written.id = days.new_id)::integer,
      count(*) filter (where written.id <> days.new_id)::integer,
      coalesce(array_agg(days.line order by days.line)
        filter (where written.id is null and days.employee_id is distinct from own_id), '{}'),
      coalesce(array_agg(days.line order by days.line) filter (where days.employee_id = own_id), '{}')
    from days left join written using (employee_id, work_date);
end;
$function$;
revoke execute on function public.import_attendance_days(uuid, jsonb) from public, anon;
