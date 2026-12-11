-- Payroll phase 4: what the calculation needs beyond attendance and rates.
-- Contribution rates are percents of gross with an effective date: a company
-- default per contribution, and optional overrides for one employee (PAY-4).
-- Like daily rates they're append-only: a wrong entry is archived and replaced.

create type public.contribution_kind as enum ('sss', 'philhealth', 'pagibig');

create table public.contribution_rates (
  id uuid primary key default gen_random_uuid(),
  kind public.contribution_kind not null,
  -- Null is the company default; otherwise this employee's override.
  employee_id uuid references public.employees (id),
  percent numeric(5, 2) not null check (percent >= 0 and percent <= 100),
  effective_date date not null,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index contribution_rates_one_per_date
  on public.contribution_rates (kind, coalesce(employee_id, '00000000-0000-0000-0000-000000000000'::uuid), effective_date)
  where archived_at is null;

create trigger contribution_rates_touch before update on public.contribution_rates
  for each row execute function public.touch_updated_at();
create trigger contribution_rates_append_only before update on public.contribution_rates
  for each row execute function public.rates_are_append_only();

-- The company defaults the Super Admin gave on 2026-10-24.
insert into public.contribution_rates (kind, percent, effective_date, created_by) values
  ('sss', 5, '2026-01-01', null),
  ('philhealth', 5, '2026-01-01', null),
  ('pagibig', 0, '2026-01-01', null);

-- Calculation switches for the open questions, so answering them is a setting
-- change rather than new code.
alter table public.pay_schedule
  -- PAY-17: holidays paid even when not worked.
  add column paid_holiday_kinds public.holiday_kind[] not null default '{regular}'
    check (paid_holiday_kinds <@ '{regular,special_non_working}'::public.holiday_kind[]),
  -- PAY-13: late and undertime stay off the payslip until the method is decided.
  add column late_deduction_enabled boolean not null default false;

alter table public.contribution_rates enable row level security;
revoke all on public.contribution_rates from anon;
revoke delete on public.contribution_rates from authenticated;

create policy "view with payroll.view" on public.contribution_rates for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.edit" on public.contribution_rates for insert to authenticated
  with check (public.has_permission('payroll', 'edit') and created_by = auth.uid());
create policy "archive with payroll.edit" on public.contribution_rates for update to authenticated
  using (public.has_permission('payroll', 'edit'));
