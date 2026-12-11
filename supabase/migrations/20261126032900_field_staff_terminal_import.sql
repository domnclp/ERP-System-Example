-- Field staff at the terminal and in the import (ATT-11, ATT-6; D13, D19).

-- The terminal never writes days for field staff: each of their punches is kept
-- unused with the problem "Field staff". The rest is unchanged from
-- 20261121040326_terminal_fills_typed_days.
create or replace function public.record_terminal_punches(p_device_sn text, p_punches jsonb)
returns integer
language plpgsql set search_path = ''
as $$
declare
  p public.terminal_punches%rowtype;
  d public.attendance_days%rowtype;
  n integer := 0;
  cur time;
  next_time time;
begin
  for p in
    with given as (
      select g.* from jsonb_to_recordset(p_punches) as g(terminal_id text, work_date date, punch_time time, slot text)
    )
    insert into public.terminal_punches (device_sn, terminal_id, work_date, punch_time, slot, employee_id)
    select p_device_sn, g.terminal_id, g.work_date, g.punch_time, g.slot,
      (select e.id from public.employees e
       where e.archived_at is null and regexp_replace(e.employee_no, '\D', '', 'g') = g.terminal_id
       limit 1)
    from given g
    order by g.work_date, g.punch_time
    on conflict (device_sn, terminal_id, work_date, punch_time) do nothing
    returning *
  loop
    n := n + 1;
    if p.employee_id is null then
      update public.terminal_punches set problem = 'No employee has this terminal ID.' where id = p.id;
      continue;
    elsif exists (
      select 1 from public.employees e join public.job_designations j on j.id = e.job_designation_id
      where e.id = p.employee_id and j.field_staff
    ) then
      update public.terminal_punches set problem = 'Field staff' where id = p.id;
      continue;
    elsif p.slot is null then
      update public.terminal_punches set problem = 'Outside the punch windows.' where id = p.id;
      continue;
    elsif not public.cutoff_open_for(p.work_date) then
      update public.terminal_punches set problem = 'The day''s cutoff is past Open.' where id = p.id;
      continue;
    end if;

    begin
      select * into d from public.attendance_days
      where employee_id = p.employee_id and work_date = p.work_date and archived_at is null
      for update;

      if not found then
        insert into public.attendance_days
          (employee_id, work_date, status, source, morning_in, morning_out, afternoon_in, afternoon_out)
        values (p.employee_id, p.work_date, 'present', 'terminal',
          case when p.slot = 'morning_in' then p.punch_time end,
          case when p.slot = 'morning_out' then p.punch_time end,
          case when p.slot = 'afternoon_in' then p.punch_time end,
          case when p.slot = 'afternoon_out' then p.punch_time end);
        update public.terminal_punches set used = true where id = p.id;
        continue;
      end if;

      -- The terminal started this day when one of its punches was used on it.
      if not exists (
        select 1 from public.terminal_punches t
        where t.employee_id = p.employee_id and t.work_date = p.work_date and t.used
      ) then
        update public.terminal_punches set problem = 'The day was entered by hand or imported.' where id = p.id;
        continue;
      end if;

      cur := (to_jsonb(d) ->> p.slot)::time;
      -- A time no used punch in this window made was typed by hand.
      if cur is not null and not exists (
        select 1 from public.terminal_punches t
        where t.employee_id = p.employee_id and t.work_date = p.work_date and t.used
          and t.slot = p.slot and t.punch_time = cur
      ) then
        update public.terminal_punches set problem = 'The time was typed by hand.' where id = p.id;
        continue;
      end if;

      next_time := case when p.slot like '%\_in' then least(cur, p.punch_time) else greatest(cur, p.punch_time) end;
      if next_time is distinct from cur then
        execute format('update public.attendance_days set %I = $1 where id = $2', p.slot) using next_time, d.id;
      end if;
      update public.terminal_punches set used = true where id = p.id;
    exception when others then
      update public.terminal_punches set problem = sqlerrm where id = p.id;
    end;
  end loop;
  return n;
end;
$$;

revoke execute on function public.record_terminal_punches(text, jsonb) from public, anon, authenticated;
grant execute on function public.record_terminal_punches(text, jsonb) to service_role;

-- For field staff, morning_in is the time in and afternoon_out the time out. A
-- time out earlier than the time in is the next day (ATT-6). The app reports a
-- field-staff row with middle times as a row problem; the attendance_days_field_day
-- check refuses one that gets here. The rest is unchanged from 20261126014448_no_own_attendance.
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
      select gen_random_uuid() as new_id, d.*, coalesce(j.field_staff, false) as field
      from jsonb_to_recordset(p_days) as d(
        line integer, employee_id uuid, work_date date,
        morning_in time, morning_out time, afternoon_in time, afternoon_out time
      )
      left join public.employees e on e.id = d.employee_id
      left join public.job_designations j on j.id = e.job_designation_id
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
