-- Withholding tax (PAY-14, deductions-and-totals ticket 05). Each payslip takes
-- BIR withholding tax from taxable pay, using the semi-monthly withholding table
-- in force on the cutoff's period end. A version holds its rows as JSON, read by
-- src/lib/withholding.ts:
--   [{ "from": 10417, "fixed": 0, "percent": 15 }, …]
-- Tax = fixed + percent of the pay over "from", on the last row whose "from"
-- the pay reaches. The first row starts at 0.

create table public.withholding_tables (
  id uuid primary key default gen_random_uuid(),
  effective_date date not null,
  rows jsonb not null check (jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) > 0),
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index withholding_tables_one_per_date
  on public.withholding_tables (effective_date) where archived_at is null;

create trigger withholding_tables_touch before update on public.withholding_tables
  for each row execute function public.touch_updated_at();

alter table public.withholding_tables enable row level security;
revoke all on public.withholding_tables from anon;
revoke delete on public.withholding_tables from authenticated;

create policy "view with payroll.view" on public.withholding_tables for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "add with payroll.edit" on public.withholding_tables for insert to authenticated
  with check ((select public.has_permission('payroll', 'edit')) and created_by = auth.uid());
create policy "change with payroll.edit" on public.withholding_tables for update to authenticated
  using ((select public.has_permission('payroll', 'edit')));

-- The BIR semi-monthly table from January 2023 (RR 11-2018, Annex E). Check it
-- against the official table before go-live (documentation/GO-LIVE.md).
insert into public.withholding_tables (effective_date, rows, created_by) values
  ('2023-01-01', '[
    {"from": 0, "fixed": 0, "percent": 0},
    {"from": 10417, "fixed": 0, "percent": 15},
    {"from": 16667, "fixed": 937.50, "percent": 20},
    {"from": 33333, "fixed": 4270.70, "percent": 25},
    {"from": 83333, "fixed": 16770.70, "percent": 30},
    {"from": 333333, "fixed": 91770.70, "percent": 35}
  ]', null);

-- A minimum wage earner pays no withholding tax; contributions still apply.
alter table public.employees add column minimum_wage boolean not null default false;

-- The whole tax rule sits behind a switch while it's being confirmed. Off here;
-- the local seed turns it on.
alter table public.payroll_settings add column withhold_tax boolean not null default false;
