-- Typed times stay (ATT-11, Super Admin 2026-11-21). When an admin types a time
-- on a day the terminal started, the sheet saves the day as entered by hand.
-- Later punches still fill its empty times. A time a punch made can still move
-- to an earlier time in or a later time out; a typed time never changes.
-- A day the terminal never touched, entered by hand or imported, stays as it is.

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
