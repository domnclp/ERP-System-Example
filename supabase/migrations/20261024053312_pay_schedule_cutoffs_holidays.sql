-- Payroll phase 2: the pay schedule, cutoff periods, and the holiday calendar.
-- The real cutoff and pay dates aren't known yet (PAY-3), so everything here is
-- editable: the schedule only shapes cutoffs created after it changes, and an
-- open cutoff's own dates can still be corrected.

-- ---------------------------------------------------------------------------
-- Pay schedule: one row. Cutoff 1 runs from the 1st to split_day, cutoff 2 from
-- the next day to the end of the month. Pay day is pay_delay_days after the end.
-- ---------------------------------------------------------------------------

create table public.pay_schedule (
  id boolean primary key default true check (id),
  split_day smallint not null default 15 check (split_day between 10 and 20),
  pay_delay_days smallint not null default 5 check (pay_delay_days between 0 and 20),
  -- Days of the week nobody works: 0 = Sunday ... 6 = Saturday.
  rest_days smallint[] not null default '{0}' check (rest_days <@ '{0,1,2,3,4,5,6}'),
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);
insert into public.pay_schedule default values;

-- ---------------------------------------------------------------------------
-- Cutoffs
-- ---------------------------------------------------------------------------

create type public.cutoff_status as enum ('open', 'in_review', 'approved', 'locked');

create table public.cutoffs (
  id uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end date not null,
  pay_date date not null,
  status public.cutoff_status not null default 'open',
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (period_end >= period_start),
  check (pay_date >= period_end),
  -- No two active cutoffs cover the same day.
  constraint cutoffs_no_overlap exclude using gist (daterange(period_start, period_end, '[]') with &&)
    where (archived_at is null)
);

-- Dates can only change while a cutoff is open; past that, payroll depends on them.
create function public.cutoff_dates_fixed_after_open()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'open'
     and (new.period_start, new.period_end, new.pay_date) is distinct from (old.period_start, old.period_end, old.pay_date) then
    raise exception 'Only an open cutoff''s dates can change.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Holidays (Philippine national holidays, editable as proclamations change)
-- ---------------------------------------------------------------------------

create type public.holiday_kind as enum ('regular', 'special_non_working', 'special_working');

create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  holiday_date date not null,
  name text not null check (length(trim(name)) > 0),
  kind public.holiday_kind not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index holidays_one_per_date on public.holidays (holiday_date) where archived_at is null;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger pay_schedule_touch before update on public.pay_schedule
  for each row execute function public.touch_updated_at();
create trigger cutoffs_touch before update on public.cutoffs
  for each row execute function public.touch_updated_at();
create trigger holidays_touch before update on public.holidays
  for each row execute function public.touch_updated_at();

create trigger cutoffs_guard before update on public.cutoffs
  for each row execute function public.enforce_edit_or_archive('payroll');
create trigger holidays_guard before update on public.holidays
  for each row execute function public.enforce_edit_or_archive('payroll');
create trigger cutoffs_dates_fixed before update on public.cutoffs
  for each row execute function public.cutoff_dates_fixed_after_open();

-- ---------------------------------------------------------------------------
-- Access: the payroll module
-- ---------------------------------------------------------------------------

alter table public.pay_schedule enable row level security;
alter table public.cutoffs enable row level security;
alter table public.holidays enable row level security;

revoke all on public.pay_schedule, public.cutoffs, public.holidays from anon;
revoke insert, delete on public.pay_schedule from authenticated;
revoke delete on public.cutoffs, public.holidays from authenticated;

create policy "view with payroll.view" on public.pay_schedule for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "change with payroll.edit" on public.pay_schedule for update to authenticated
  using (public.has_permission('payroll', 'edit'));

create policy "view with payroll.view" on public.cutoffs for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.create" on public.cutoffs for insert to authenticated
  with check (public.has_permission('payroll', 'create') and created_by = auth.uid() and status = 'open');
create policy "change with payroll.edit or archive" on public.cutoffs for update to authenticated
  using (public.has_permission('payroll', 'edit') or public.has_permission('payroll', 'delete'));

create policy "view with payroll.view" on public.holidays for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.edit" on public.holidays for insert to authenticated
  with check (public.has_permission('payroll', 'edit'));
create policy "change with payroll.edit or archive" on public.holidays for update to authenticated
  using (public.has_permission('payroll', 'edit') or public.has_permission('payroll', 'delete'));

-- ---------------------------------------------------------------------------
-- 2026 national holidays, Proclamation No. 1006 (s. 2025). Not test data: the
-- real calendar. Eid'l Fitr and Eid'l Adha are proclaimed separately each year;
-- add them when announced.
-- ---------------------------------------------------------------------------

insert into public.holidays (holiday_date, name, kind) values
  ('2026-01-01', 'New Year''s Day', 'regular'),
  ('2026-02-17', 'Chinese New Year', 'special_non_working'),
  ('2026-02-25', 'EDSA People Power Revolution Anniversary', 'special_working'),
  ('2026-04-02', 'Maundy Thursday', 'regular'),
  ('2026-04-03', 'Good Friday', 'regular'),
  ('2026-04-04', 'Black Saturday', 'special_non_working'),
  ('2026-04-09', 'Araw ng Kagitingan', 'regular'),
  ('2026-05-01', 'Labor Day', 'regular'),
  ('2026-06-12', 'Independence Day', 'regular'),
  ('2026-08-21', 'Ninoy Aquino Day', 'special_non_working'),
  ('2026-08-31', 'National Heroes Day', 'regular'),
  ('2026-11-01', 'All Saints'' Day', 'special_non_working'),
  ('2026-11-02', 'All Souls'' Day', 'special_non_working'),
  ('2026-11-30', 'Bonifacio Day', 'regular'),
  ('2026-12-08', 'Feast of the Immaculate Conception', 'special_non_working'),
  ('2026-12-24', 'Christmas Eve', 'special_non_working'),
  ('2026-12-25', 'Christmas Day', 'regular'),
  ('2026-12-30', 'Rizal Day', 'regular'),
  ('2026-12-31', 'Last Day of the Year', 'special_non_working');
