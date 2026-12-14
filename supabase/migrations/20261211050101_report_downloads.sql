-- Download log (PAY-10, payroll compliance ticket 02). The report export routes
-- add a row after their Payroll Export check, so a card's "download" step on
-- Reports & Exports ticks itself. Insert-only: nothing updates or deletes a row.

create type public.report_kind as enum (
  'sss', 'philhealth', 'pagibig', 'bir_1601c',
  'thirteenth_month', 'bir_2316', 'alphalist', 'annex_f'
);

-- The period is the month for the monthly reports, and January 1 of the year
-- for the year-end ones. Who and when come from the defaults only.
create table public.report_downloads (
  id bigint generated always as identity primary key,
  report public.report_kind not null,
  period date not null check (
    period = date_trunc('month', period)::date
    and (report in ('sss', 'philhealth', 'pagibig', 'bir_1601c') or extract(month from period) = 1)
  ),
  downloaded_by uuid not null default auth.uid() references auth.users (id),
  downloaded_at timestamptz not null default now()
);

create index report_downloads_period on public.report_downloads (period, report);

alter table public.report_downloads enable row level security;
revoke all on public.report_downloads from anon, authenticated;
grant select on public.report_downloads to authenticated;
grant insert (report, period) on public.report_downloads to authenticated;

create policy "view with payroll.view" on public.report_downloads for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "add with payroll.export" on public.report_downloads for insert to authenticated
  with check ((select public.has_permission('payroll', 'export')));
