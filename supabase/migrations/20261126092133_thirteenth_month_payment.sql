-- PAY-8: the 13th-month payment. Once December's first cutoff is approved, Pay
-- 13th month saves what each employee is owed by December 24: basic pay on
-- approved payslips plus December 16–31 estimated at full attendance, ÷ 12.
-- One row per employee and year, never changed afterwards (adr/0006).

create table public.thirteenth_month_payments (
  id uuid primary key default gen_random_uuid(),
  year int not null check (year between 2000 and 2100),
  employee_id uuid not null references public.employees (id),
  basic_pay numeric(12, 2) not null check (basic_pay >= 0),
  estimated_days int not null check (estimated_days between 0 and 16),
  -- The daily rate on December 1–15; null when there was none to estimate with.
  daily_rate numeric(12, 2) check (daily_rate >= 0),
  amount numeric(12, 2) not null check (amount >= 0),
  paid_on date not null default (now() at time zone 'Asia/Manila')::date,
  saved_by uuid not null references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  unique (employee_id, year)
);

alter table public.thirteenth_month_payments enable row level security;
revoke all on public.thirteenth_month_payments from anon;
revoke update, delete on public.thirteenth_month_payments from authenticated;

create policy "view with payroll.view" on public.thirteenth_month_payments for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "pay with payroll.approve" on public.thirteenth_month_payments for insert to authenticated
  with check ((select public.has_permission('payroll', 'approve')) and saved_by = auth.uid());

-- The amounts never estimate the first half of December.
create function public.thirteenth_month_payment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.cutoffs c
    where c.archived_at is null
      and c.half = 'first'
      and c.pay_month = make_date(new.year, 12, 1)
      and c.status in ('approved', 'locked')
  ) then
    raise exception 'Approve December''s first cutoff of % before paying the 13th month.', new.year using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger thirteenth_month_payment_rules before insert on public.thirteenth_month_payments
  for each row execute function public.thirteenth_month_payment_rules();

-- PAY-8: a 13th-month shortfall is what was earned after December 24, added on
-- January's first cutoff. It's pay added only and never taxed on its cutoff.
alter table public.adjustments
  drop constraint adjustments_kind_check,
  add constraint adjustments_kind_check check (kind in ('other', 'other_benefit', 'basic_correction', 'thirteenth_month_shortfall')),
  add constraint adjustments_thirteenth_month_shortfall_paid check (kind <> 'thirteenth_month_shortfall' or (amount > 0 and not taxable));
