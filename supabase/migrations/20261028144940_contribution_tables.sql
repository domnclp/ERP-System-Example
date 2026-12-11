-- Contribution tables (PAY-4, deductions-and-totals ticket 02). Each agency's
-- official schedule of monthly pay brackets replaces the flat percent of gross.
-- A version holds its rows as JSON, read by src/lib/contributions.ts:
--   [{ "from": 0, "to": 5249.99,
--      "employee": { "kind": "fixed" | "percent", "value": 250 },
--      "employer": { "kind": "fixed" | "percent", "value": 500 },
--      "ec": 10 }, …]   (the last row's "to" is null)
-- Contributions are taken once a month on the month-end cutoff, from the
-- month's gross pay; the employer share and EC are saved with the payslip.

create table public.contribution_tables (
  id uuid primary key default gen_random_uuid(),
  agency public.contribution_kind not null,
  effective_date date not null,
  rows jsonb not null check (jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) > 0),
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index contribution_tables_one_per_date
  on public.contribution_tables (agency, effective_date) where archived_at is null;

create trigger contribution_tables_touch before update on public.contribution_tables
  for each row execute function public.touch_updated_at();

alter table public.contribution_tables enable row level security;
revoke all on public.contribution_tables from anon;
revoke delete on public.contribution_tables from authenticated;

create policy "view with payroll.view" on public.contribution_tables for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "add with payroll.edit" on public.contribution_tables for insert to authenticated
  with check ((select public.has_permission('payroll', 'edit')) and created_by = auth.uid());
create policy "change with payroll.edit" on public.contribution_tables for update to authenticated
  using ((select public.has_permission('payroll', 'edit')));

-- The official tables, from third-party summaries of the circulars; check them
-- against SSS Circular 2024-006, PhilHealth Circular 2020-0005 and HDMF
-- Circular 460 before go-live (documentation/GO-LIVE.md).
--
-- SSS from January 2025: 15% of the monthly salary credit (MSC), 5% employee
-- and 10% employer. MSC runs ₱5,000 to ₱35,000 in ₱500 steps; each bracket is
-- the MSC ± ₱250. EC is ₱10 below an MSC of ₱15,000, ₱30 from it.
insert into public.contribution_tables (agency, effective_date, rows, created_by)
select 'sss', '2025-01-01', jsonb_agg(
  jsonb_build_object(
    'from', case when msc = 5000 then 0 else msc - 250 end,
    'to', case when msc = 35000 then null else msc + 249.99 end,
    'employee', jsonb_build_object('kind', 'fixed', 'value', msc * 0.05),
    'employer', jsonb_build_object('kind', 'fixed', 'value', msc * 0.10),
    'ec', case when msc < 15000 then 10 else 30 end
  ) order by msc), null
from generate_series(5000, 35000, 500) as msc;

-- PhilHealth from 2024: 5% of monthly pay split evenly, on pay between ₱10,000
-- and ₱100,000.
insert into public.contribution_tables (agency, effective_date, rows, created_by) values
  ('philhealth', '2024-01-01', '[
    {"from": 0, "to": 9999.99, "employee": {"kind": "fixed", "value": 250}, "employer": {"kind": "fixed", "value": 250}, "ec": 0},
    {"from": 10000, "to": 99999.99, "employee": {"kind": "percent", "value": 2.5}, "employer": {"kind": "percent", "value": 2.5}, "ec": 0},
    {"from": 100000, "to": null, "employee": {"kind": "fixed", "value": 2500}, "employer": {"kind": "fixed", "value": 2500}, "ec": 0}
  ]', null),
-- Pag-IBIG from February 2024: 1% (employee) on pay up to ₱1,500, 2% above,
-- with the fund salary capped at ₱10,000; the employer pays 2%.
  ('pagibig', '2024-02-01', '[
    {"from": 0, "to": 1500, "employee": {"kind": "percent", "value": 1}, "employer": {"kind": "percent", "value": 2}, "ec": 0},
    {"from": 1500.01, "to": 10000, "employee": {"kind": "percent", "value": 2}, "employer": {"kind": "percent", "value": 2}, "ec": 0},
    {"from": 10000.01, "to": null, "employee": {"kind": "fixed", "value": 200}, "employer": {"kind": "fixed", "value": 200}, "ec": 0}
  ]', null);

-- The flat percents and per-employee overrides they replace. Nothing is live
-- yet, so only fake local rows go.
drop table public.contribution_rates;
