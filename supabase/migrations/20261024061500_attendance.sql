-- Payroll phase 3: attendance, cash advances (bale) and overtime.
-- One attendance row per employee per day, entered by hand or imported from a
-- CSV now, and sent by the face terminal later (ATT-1, ATT-2). Late and
-- undertime minutes are worked out in the app from the times and the work day
-- below (src/lib/attendance.ts), so changing the rules never rewrites records.
-- Nothing can change for a day whose cutoff is past Open.

-- ---------------------------------------------------------------------------
-- The regular work day (draft values; real hours to confirm)
-- ---------------------------------------------------------------------------

alter table public.pay_schedule
  add column work_start time not null default '08:00',
  add column work_end time not null default '17:00',
  add column break_minutes smallint not null default 60 check (break_minutes between 0 and 180),
  add column grace_minutes smallint not null default 15 check (grace_minutes between 0 and 60),
  add constraint pay_schedule_work_day check (work_end > work_start);

-- ---------------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------------

-- present: a full day (late or undertime still possible); half_day: counts 0.5;
-- absent: no pay; leave: annual leave (service incentive leave), paid as a day.
create type public.attendance_status as enum ('present', 'half_day', 'absent', 'leave');
create type public.attendance_source as enum ('manual', 'import', 'terminal');

create table public.attendance_days (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  work_date date not null,
  status public.attendance_status not null,
  time_in time,
  time_out time,
  source public.attendance_source not null default 'manual',
  -- An attendance override: a late arrival or undertime the admin excused.
  excused boolean not null default false,
  note text,
  entered_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (time_out is null or time_in is null or time_out > time_in),
  check (status in ('present', 'half_day') or (time_in is null and time_out is null)),
  -- Excusing needs a reason on record.
  check (not excused or length(trim(coalesce(note, ''))) > 0)
);
create unique index attendance_one_per_day
  on public.attendance_days (employee_id, work_date) where archived_at is null;

-- ---------------------------------------------------------------------------
-- Cash advances (bale): entered in days, deducted in the cutoff chosen
-- ---------------------------------------------------------------------------

create table public.cash_advances (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  cutoff_id uuid not null references public.cutoffs (id),
  days numeric(4, 1) not null check (days > 0 and days <= 15),
  note text,
  entered_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Overtime: recorded as pending; counts only once approved (PAY-11)
-- ---------------------------------------------------------------------------

create type public.overtime_status as enum ('pending', 'approved', 'rejected');

create table public.overtime (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  work_date date not null,
  minutes smallint not null check (minutes > 0 and minutes <= 960),
  reason text not null check (length(trim(reason)) > 0),
  status public.overtime_status not null default 'pending',
  requested_by uuid references auth.users (id) default auth.uid(),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

-- The cutoff a date belongs to must still be open (or not exist yet).
create function public.cutoff_open_for(p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.cutoffs c
    where c.archived_at is null
      and p_date between c.period_start and c.period_end
      and c.status <> 'open'
  );
$$;

create function public.attendance_needs_open_cutoff()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  d date;
begin
  if tg_table_name = 'cash_advances' then
    if not exists (select 1 from public.cutoffs c where c.id = new.cutoff_id and c.status = 'open' and c.archived_at is null) then
      raise exception 'That cutoff is past Open, so its cash advances are fixed.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and new.cutoff_id <> old.cutoff_id
       and not exists (select 1 from public.cutoffs c where c.id = old.cutoff_id and c.status = 'open') then
      raise exception 'That cutoff is past Open, so its cash advances are fixed.' using errcode = '42501';
    end if;
    return new;
  end if;

  d := new.work_date;
  if not public.cutoff_open_for(d) or (tg_op = 'UPDATE' and not public.cutoff_open_for(old.work_date)) then
    raise exception 'The cutoff for % is past Open, so its attendance is fixed.', to_char(d, 'DD Mon YYYY') using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Only an admin with Payroll Approve decides overtime, and they record who and when.
create function public.overtime_decisions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
    if not public.has_permission('payroll', 'approve') then
      raise exception 'Approving overtime needs the Payroll Approve permission.' using errcode = '42501';
    end if;
    new.decided_by := auth.uid();
    new.decided_at := case when new.status = 'pending' then null else now() end;
  elsif old.status <> 'pending'
    and (new.minutes, new.work_date, new.reason, new.employee_id) is distinct from (old.minutes, old.work_date, old.reason, old.employee_id) then
    raise exception 'Decided overtime can''t be changed. Set it back to pending first.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger attendance_days_touch before update on public.attendance_days
  for each row execute function public.touch_updated_at();
create trigger cash_advances_touch before update on public.cash_advances
  for each row execute function public.touch_updated_at();
create trigger overtime_touch before update on public.overtime
  for each row execute function public.touch_updated_at();

create trigger attendance_days_guard before update on public.attendance_days
  for each row execute function public.enforce_edit_or_archive('payroll');
create trigger cash_advances_guard before update on public.cash_advances
  for each row execute function public.enforce_edit_or_archive('payroll');

create trigger attendance_days_open_cutoff before insert or update on public.attendance_days
  for each row execute function public.attendance_needs_open_cutoff();
create trigger cash_advances_open_cutoff before insert or update on public.cash_advances
  for each row execute function public.attendance_needs_open_cutoff();
create trigger overtime_open_cutoff before insert or update on public.overtime
  for each row execute function public.attendance_needs_open_cutoff();
create trigger overtime_decide before insert or update on public.overtime
  for each row execute function public.overtime_decisions();

-- ---------------------------------------------------------------------------
-- Access: the payroll module. Entering needs Create, correcting needs Edit,
-- archiving needs Delete, deciding overtime needs Approve.
-- ---------------------------------------------------------------------------

alter table public.attendance_days enable row level security;
alter table public.cash_advances enable row level security;
alter table public.overtime enable row level security;

revoke all on public.attendance_days, public.cash_advances, public.overtime from anon;
revoke delete on public.attendance_days, public.cash_advances, public.overtime from authenticated;

create policy "view with payroll.view" on public.attendance_days for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.create" on public.attendance_days for insert to authenticated
  with check (public.has_permission('payroll', 'create') and entered_by = auth.uid());
create policy "change with payroll.edit or archive" on public.attendance_days for update to authenticated
  using (public.has_permission('payroll', 'edit') or public.has_permission('payroll', 'delete'));

create policy "view with payroll.view" on public.cash_advances for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.create" on public.cash_advances for insert to authenticated
  with check (public.has_permission('payroll', 'create') and entered_by = auth.uid());
create policy "change with payroll.edit or archive" on public.cash_advances for update to authenticated
  using (public.has_permission('payroll', 'edit') or public.has_permission('payroll', 'delete'));

create policy "view with payroll.view" on public.overtime for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.create" on public.overtime for insert to authenticated
  with check (public.has_permission('payroll', 'create') and requested_by = auth.uid());
create policy "change with payroll.edit or approve" on public.overtime for update to authenticated
  using (public.has_permission('payroll', 'edit') or public.has_permission('payroll', 'approve'));
