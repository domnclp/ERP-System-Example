-- Nobody enters or decides their own attendance (ACC-3, field staff spec D21, S3).
-- An admin linked to an employee can't insert, change, archive or decide that
-- employee's attendance days. The Super Admin is no exception. Trusted code
-- (the terminal, seeds) runs without a signed-in admin and isn't blocked.

-- The employee linked to the signed-in admin's account, if any.
create function public.own_employee_id()
 returns uuid
 language sql
 stable security definer
 set search_path to ''
as $function$
  select employee_id from public.admin_accounts where user_id = auth.uid();
$function$;
revoke execute on function public.own_employee_id() from public, anon;

-- Named to run before the other attendance guards, so this sentence wins.
create function public.attendance_days_not_own()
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
  return new;
end;
$function$;

create trigger attendance_days_a_not_own before insert or update on public.attendance_days
  for each row execute function public.attendance_days_not_own();

-- Fill in present days skips the admin's own days and says how many (S3).
drop function public.fill_present_days(date[]);
create function public.fill_present_days(p_days date[])
 returns table(added integer, skipped integer)
 language sql
 set search_path to ''
as $function$
  with open_days as (
    select e.id as employee_id, d.day
    from public.employees e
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
    select o.employee_id, o.day, 'present', s.work_start, s.morning_end, s.afternoon_start, s.work_end, 'manual'
    from open_days o
    cross join public.payroll_settings s
    where o.employee_id is distinct from public.own_employee_id()
    returning 1
  )
  select (select count(*)::integer from written),
    (select count(*)::integer from open_days where employee_id = public.own_employee_id());
$function$;

-- The import reports the admin's own rows in `own` and imports the rest (S3).
drop function public.import_attendance_days(uuid, jsonb);
create function public.import_attendance_days(p_cutoff_id uuid, p_days jsonb)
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
      select gen_random_uuid() as new_id, d.*
      from jsonb_to_recordset(p_days) as d(
        line integer, employee_id uuid, work_date date,
        morning_in time, morning_out time, afternoon_in time, afternoon_out time
      )
    ), written as (
      insert into public.attendance_days as current_day
        (id, employee_id, work_date, morning_in, morning_out, afternoon_in, afternoon_out, ends_next_day, status, source)
      select new_id, employee_id, work_date, morning_in, morning_out, afternoon_in, afternoon_out,
        coalesce(afternoon_out < afternoon_in, false), 'present', 'import'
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
