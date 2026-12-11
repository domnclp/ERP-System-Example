-- Payroll phase 1: government ID numbers on employees, and daily rate history.
-- The department rate is the default; an individual rate overrides it. Every rate
-- has an effective date so past cutoffs keep the rate that applied then (PAY-2).
-- Rates are append-only: a wrong entry is archived and a new one added (adr/0003).

-- ---------------------------------------------------------------------------
-- Government ID numbers (stricter protection is deferred, REC-3)
-- ---------------------------------------------------------------------------

alter table public.employees
  add column sss_no text,
  add column philhealth_no text,
  add column pagibig_no text,
  add column tin text;

-- ---------------------------------------------------------------------------
-- Rates
-- ---------------------------------------------------------------------------

create table public.department_rates (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id),
  daily_rate numeric(10, 2) not null check (daily_rate > 0),
  effective_date date not null,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index department_rates_one_per_date
  on public.department_rates (department_id, effective_date) where archived_at is null;

create table public.employee_rates (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  daily_rate numeric(10, 2) not null check (daily_rate > 0),
  effective_date date not null,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index employee_rates_one_per_date
  on public.employee_rates (employee_id, effective_date) where archived_at is null;

-- A saved rate never changes; the only allowed update is archiving it.
create function public.rates_are_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at') then
    raise exception 'A saved rate can''t be changed. Archive it and add a new one.' using errcode = '42501';
  end if;
  if old.archived_at is not null and new.archived_at is null then
    raise exception 'An archived rate stays archived. Add a new one instead.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger department_rates_touch before update on public.department_rates
  for each row execute function public.touch_updated_at();
create trigger employee_rates_touch before update on public.employee_rates
  for each row execute function public.touch_updated_at();
create trigger department_rates_append_only before update on public.department_rates
  for each row execute function public.rates_are_append_only();
create trigger employee_rates_append_only before update on public.employee_rates
  for each row execute function public.rates_are_append_only();

-- ---------------------------------------------------------------------------
-- Access: rates are pay data, so they belong to the payroll module.
-- Adding a rate or archiving a mistaken one both need Payroll Edit.
-- ---------------------------------------------------------------------------

alter table public.department_rates enable row level security;
alter table public.employee_rates enable row level security;

revoke all on public.department_rates, public.employee_rates from anon;
revoke delete on public.department_rates, public.employee_rates from authenticated;

create policy "view with payroll.view" on public.department_rates for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.edit" on public.department_rates for insert to authenticated
  with check (public.has_permission('payroll', 'edit') and created_by = auth.uid());
create policy "archive with payroll.edit" on public.department_rates for update to authenticated
  using (public.has_permission('payroll', 'edit'));

create policy "view with payroll.view" on public.employee_rates for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.edit" on public.employee_rates for insert to authenticated
  with check (public.has_permission('payroll', 'edit') and created_by = auth.uid());
create policy "archive with payroll.edit" on public.employee_rates for update to authenticated
  using (public.has_permission('payroll', 'edit'));
