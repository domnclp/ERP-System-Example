-- Government loans (PAY-4, contributions-and-loans ticket 03). An SSS or
-- Pag-IBIG loan entered once per employee from the agency's billing: its kind,
-- monthly amount and first and last month. The agency follows from the kind.
-- A changed amount is an archive plus a new loan; never deleted (adr/0003).

create table public.government_loans (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  kind text not null check (kind in ('sss_salary', 'sss_calamity', 'pagibig_multi_purpose', 'pagibig_calamity')),
  monthly_amount numeric(12, 2) not null,
  first_month date not null check (first_month = date_trunc('month', first_month)::date),
  last_month date not null check (last_month = date_trunc('month', last_month)::date),
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index government_loans_employee on public.government_loans (employee_id);

create trigger government_loans_touch before update on public.government_loans
  for each row execute function public.touch_updated_at();

alter table public.government_loans enable row level security;
revoke all on public.government_loans from anon;
revoke delete on public.government_loans from authenticated;

create policy "view with payroll.view" on public.government_loans for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "add with payroll.edit" on public.government_loans for insert to authenticated
  with check ((select public.has_permission('payroll', 'edit')) and created_by = auth.uid());
create policy "change with payroll.edit" on public.government_loans for update to authenticated
  using ((select public.has_permission('payroll', 'edit')));

-- The rules a loan never breaks, in words the form can show.
create function public.government_loans_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (new.employee_id, new.kind, new.monthly_amount, new.first_month, new.last_month)
      is distinct from (old.employee_id, old.kind, old.monthly_amount, old.first_month, old.last_month) then
    raise exception 'A government loan can''t change. Archive it and add a new one from the month it changes.' using errcode = '23514';
  end if;
  if new.monthly_amount <= 0 then
    raise exception 'The monthly amount must be more than ₱0.' using errcode = '23514';
  end if;
  if new.last_month < new.first_month then
    raise exception 'The last month can''t be before the first month. Change one of them.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger government_loans_rules before insert or update on public.government_loans
  for each row execute function public.government_loans_rules();
