-- Maternity leave periods (PAY-27, RA 11210). A Payroll approver records the
-- period once: its start, its length in calendar days (105; 120 for a solo
-- parent; 60 after a miscarriage or emergency termination) and the date she
-- filed with SSS. Every working day in it becomes a Maternity leave day, which
-- pays ₱0 and isn't an absence. Attendance days aren't tied to a cutoff, so the
-- days are written whether or not their cutoff exists yet. Maternity leave
-- doesn't make a day request: recording the period is the approver's decision.

create table public.maternity_leave_periods (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  starts_on date not null,
  days smallint not null,
  filed_on date not null,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint maternity_leave_periods_days check (days in (60, 105, 120))
);
create index maternity_leave_periods_employee on public.maternity_leave_periods (employee_id) where archived_at is null;

alter table public.maternity_leave_periods enable row level security;
revoke all on public.maternity_leave_periods from anon;
revoke delete on public.maternity_leave_periods from authenticated;

create policy "view with payroll.approve" on public.maternity_leave_periods for select to authenticated
  using ((select public.has_permission('payroll', 'approve')));
create policy "add with payroll.approve" on public.maternity_leave_periods for insert to authenticated
  with check ((select public.has_permission('payroll', 'approve')));
create policy "change with payroll.approve" on public.maternity_leave_periods for update to authenticated
  using ((select public.has_permission('payroll', 'approve')));

-- Whether a live period of this employee covers this working day. Rest days
-- and holidays off work in the period stay as they are.
-- shortcut: a holiday added or archived after the period is recorded doesn't refill its days; archive and re-enter the period if that happens.
create function public.maternity_leave_covers(p_employee uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.pay_day_off_reason(p_date) is null and exists (
    select 1 from public.maternity_leave_periods m
    where m.employee_id = p_employee and m.archived_at is null
      and p_date between m.starts_on and m.starts_on + m.days - 1
  );
$$;
revoke execute on function public.maternity_leave_covers(uuid, date) from public, anon, authenticated;

-- Who may have a period, and when. A period can't change: a wrong one is
-- archived and entered again.
create function public.maternity_leave_period_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pd public.employee_personal_details;
  c public.cutoffs;
  last_day date := new.starts_on + new.days - 1;
begin
  if tg_op = 'UPDATE' then
    if old.archived_at is not null then
      raise exception 'An archived maternity leave period can''t be restored. Record it again.' using errcode = '23514';
    end if;
    if (to_jsonb(new) - 'archived_at') <> (to_jsonb(old) - 'archived_at') then
      raise exception 'A maternity leave period can''t be changed. Archive it and record it again.' using errcode = '23514';
    end if;
    return new;
  end if;

  select * into pd from public.employee_personal_details where employee_id = new.employee_id;
  if pd.sex is distinct from 'female' then
    raise exception 'Maternity leave is for a woman. Set the sex to Female on the employee page.' using errcode = '23514';
  end if;
  if new.days = 120 and not pd.solo_parent then
    raise exception '120 days is for a solo parent. Mark her as a solo parent first, or choose 105 days.' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.maternity_leave_periods m
    where m.employee_id = new.employee_id and m.archived_at is null
      and m.starts_on <= last_day and new.starts_on <= m.starts_on + m.days - 1
  ) then
    raise exception 'She already has maternity leave on some of these days. Archive that period first.' using errcode = '23514';
  end if;
  -- Its days are written now, so no cutoff over them may be past Open (adr/0006).
  select * into c from public.cutoffs
  where archived_at is null and status <> 'open'
    and period_start <= last_day and new.starts_on <= period_end
  order by period_start
  limit 1;
  if found then
    raise exception 'The % cutoff is past Open, so its days can''t become maternity leave. Start the period after it.',
      public.period_label(c.period_start, c.period_end) using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger maternity_leave_periods_rules before insert or update on public.maternity_leave_periods
  for each row execute function public.maternity_leave_period_rules();

-- Writes the period's days: an entry already on a working day in it is
-- archived and replaced by Maternity leave. Archiving the period archives them.
create function public.maternity_leave_fill_days()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_day date := new.starts_on + new.days - 1;
begin
  if tg_op = 'UPDATE' then
    if old.archived_at is null and new.archived_at is not null then
      update public.attendance_days set archived_at = now()
      where employee_id = new.employee_id and archived_at is null and status = 'maternity_leave'
        and work_date between new.starts_on and last_day;
    end if;
    return null;
  end if;

  update public.attendance_days set archived_at = now()
  where employee_id = new.employee_id and archived_at is null
    and work_date between new.starts_on and last_day
    and public.pay_day_off_reason(work_date) is null;

  insert into public.attendance_days (employee_id, work_date, status, source)
  select new.employee_id, g.day::date, 'maternity_leave', 'manual'
  from generate_series(new.starts_on, last_day, interval '1 day') g(day)
  where public.pay_day_off_reason(g.day::date) is null;
  return null;
end;
$$;

create trigger maternity_leave_periods_fill after insert or update on public.maternity_leave_periods
  for each row execute function public.maternity_leave_fill_days();

-- Maternity leave days come only from a period, and while it stands they
-- can't be changed by hand, by the import or by the terminal.
create function public.attendance_maternity_days()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.archived_at is null and old.status = 'maternity_leave'
     and public.maternity_leave_covers(old.employee_id, old.work_date) then
    raise exception '% is in a maternity leave period. A Payroll approver can change the period on the employee page.',
      to_char(old.work_date, 'FMMon FMDD, YYYY') using errcode = '23514';
  end if;
  if new.archived_at is null and (new.status = 'maternity_leave') <> public.maternity_leave_covers(new.employee_id, new.work_date) then
    if new.status = 'maternity_leave' then
      raise exception 'Maternity leave is recorded as a period on the employee page.' using errcode = '23514';
    end if;
    raise exception '% is in a maternity leave period. A Payroll approver can change the period on the employee page.',
      to_char(new.work_date, 'FMMon FMDD, YYYY') using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger attendance_days_maternity before insert or update on public.attendance_days
  for each row execute function public.attendance_maternity_days();
