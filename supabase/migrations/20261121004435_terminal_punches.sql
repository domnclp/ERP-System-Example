-- The face terminal's punches (ATT-2, ATT-11). The terminal pushes each punch to
-- /iclock/cdata; the route keeps every punch here, then fills the employee's
-- attendance day from the ones it can use. Only employee ID and time are kept (ATT-3).

create table public.terminal_punches (
  id uuid primary key default gen_random_uuid(),
  device_sn text not null,
  terminal_id text not null,
  work_date date not null,
  punch_time time not null,
  slot text check (slot in ('morning_in', 'morning_out', 'afternoon_in', 'afternoon_out')),
  employee_id uuid references public.employees (id),
  used boolean not null default false,
  problem text,
  received_at timestamptz not null default now(),
  -- The terminal sends a punch again after a failed push.
  unique (device_sn, terminal_id, work_date, punch_time)
);

alter table public.terminal_punches enable row level security;
create policy "Payroll View reads terminal punches" on public.terminal_punches for select
  to authenticated using (public.has_permission('payroll', 'view'));
revoke insert, update, delete, truncate on public.terminal_punches from anon, authenticated;

-- Saves a batch of punches from one terminal and returns how many were new.
-- A punch fills its session on the employee's day: the earliest time in and the
-- latest time out in the window. A day entered by hand or imported is never
-- overwritten, and a punch that can't be used is kept with the reason.
create function public.record_terminal_punches(p_device_sn text, p_punches jsonb)
returns integer
language plpgsql set search_path = ''
as $$
declare
  p public.terminal_punches%rowtype;
  n integer := 0;
  written integer;
begin
  for p in
    with given as (
      select d.* from jsonb_to_recordset(p_punches) as d(terminal_id text, work_date date, punch_time time, slot text)
    )
    insert into public.terminal_punches (device_sn, terminal_id, work_date, punch_time, slot, employee_id)
    select p_device_sn, g.terminal_id, g.work_date, g.punch_time, g.slot,
      (select e.id from public.employees e
       where e.archived_at is null and regexp_replace(e.employee_no, '\D', '', 'g') = g.terminal_id
       limit 1)
    from given g
    on conflict (device_sn, terminal_id, work_date, punch_time) do nothing
    returning *
  loop
    n := n + 1;
    if p.employee_id is null then
      update public.terminal_punches set problem = 'No employee has this terminal ID.' where id = p.id;
    elsif p.slot is null then
      update public.terminal_punches set problem = 'Outside the punch windows.' where id = p.id;
    elsif not public.cutoff_open_for(p.work_date) then
      update public.terminal_punches set problem = 'The day''s cutoff is past Open.' where id = p.id;
    else
      begin
        insert into public.attendance_days as day
          (employee_id, work_date, status, source, morning_in, morning_out, afternoon_in, afternoon_out)
        values (p.employee_id, p.work_date, 'present', 'terminal',
          case when p.slot = 'morning_in' then p.punch_time end,
          case when p.slot = 'morning_out' then p.punch_time end,
          case when p.slot = 'afternoon_in' then p.punch_time end,
          case when p.slot = 'afternoon_out' then p.punch_time end)
        on conflict (employee_id, work_date) where archived_at is null do update
        set morning_in = least(day.morning_in, excluded.morning_in),
            morning_out = greatest(day.morning_out, excluded.morning_out),
            afternoon_in = least(day.afternoon_in, excluded.afternoon_in),
            afternoon_out = greatest(day.afternoon_out, excluded.afternoon_out)
        where day.source = 'terminal';
        get diagnostics written = row_count;
        update public.terminal_punches
        set used = written > 0,
            problem = case when written = 0 then 'The day was entered by hand or imported.' end
        where id = p.id;
      exception when others then
        update public.terminal_punches set problem = sqlerrm where id = p.id;
      end;
    end if;
  end loop;
  return n;
end;
$$;

revoke execute on function public.record_terminal_punches(text, jsonb) from public, anon, authenticated;
grant execute on function public.record_terminal_punches(text, jsonb) to service_role;
