-- Previous employer pay (PAY-23, ticket 05). Someone hired during the year
-- brings the taxable pay and tax withheld from their previous employer's
-- Certificate of Compensation (BIR 2316); the year-end tax adjustment counts
-- both. One row per employee and year, changed in place until a year-end
-- adjustment that used it is approved.

create table public.previous_employer_pay (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  year int not null check (year between 2000 and 2100),
  taxable_pay numeric(12, 2) not null check (taxable_pay >= 0),
  tax_withheld numeric(12, 2) not null check (tax_withheld >= 0),
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index previous_employer_pay_one_per_year
  on public.previous_employer_pay (employee_id, year) where archived_at is null;

create trigger previous_employer_pay_touch before update on public.previous_employer_pay
  for each row execute function public.touch_updated_at();

alter table public.previous_employer_pay enable row level security;
revoke all on public.previous_employer_pay from anon;
revoke delete on public.previous_employer_pay from authenticated;

create policy "view with payroll.view" on public.previous_employer_pay for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "add with payroll.edit" on public.previous_employer_pay for insert to authenticated
  with check ((select public.has_permission('payroll', 'edit')) and created_by = auth.uid());
create policy "change with payroll.edit" on public.previous_employer_pay for update to authenticated
  using ((select public.has_permission('payroll', 'edit')));

-- Once an approved year-end adjustment used these figures, they stay (adr/0006).
create function public.previous_employer_pay_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  used date;
begin
  select min(c.period_end) into used
  from public.payslips p
  join public.cutoffs c on c.id = p.cutoff_id
  where p.employee_id = new.employee_id
    and p.archived_at is null
    and c.archived_at is null
    and c.status in ('approved', 'locked')
    and extract(year from c.pay_month) = new.year
    and jsonb_typeof(p.lines -> 'yearEnd') = 'object';
  if used is not null then
    raise exception 'The approved cutoff ending %, % squared this year''s tax with these figures, so they can''t change.',
      public.month_day(used), extract(year from used) using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger previous_employer_pay_rules before insert or update on public.previous_employer_pay
  for each row execute function public.previous_employer_pay_rules();
