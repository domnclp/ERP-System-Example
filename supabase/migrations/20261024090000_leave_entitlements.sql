-- Payroll phase 6: annual leave (service incentive leave, PAY-9). Every employee
-- gets 5 paid days a year unless an entitlement row says otherwise (a starting
-- balance carried over from Excel, or a different allowance). Days used are the
-- attendance entries marked as annual leave, so there's nothing to keep in step.

create table public.leave_entitlements (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  year smallint not null check (year between 2020 and 2100),
  days numeric(4, 1) not null check (days >= 0 and days <= 60),
  note text,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index leave_entitlements_one_per_year
  on public.leave_entitlements (employee_id, year) where archived_at is null;

create trigger leave_entitlements_touch before update on public.leave_entitlements
  for each row execute function public.touch_updated_at();
-- Changing an allowance means archiving the old one and adding the new one.
create trigger leave_entitlements_append_only before update on public.leave_entitlements
  for each row execute function public.rates_are_append_only();

alter table public.leave_entitlements enable row level security;
revoke all on public.leave_entitlements from anon;
revoke delete on public.leave_entitlements from authenticated;

create policy "view with payroll.view" on public.leave_entitlements for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.edit" on public.leave_entitlements for insert to authenticated
  with check (public.has_permission('payroll', 'edit') and created_by = auth.uid());
create policy "archive with payroll.edit" on public.leave_entitlements for update to authenticated
  using (public.has_permission('payroll', 'edit'));
