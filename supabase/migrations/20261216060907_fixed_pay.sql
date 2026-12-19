-- Fixed pay (PAY-28): a regular paid the daily rate × 13 days on every cutoff.
-- An employee's pay basis changes are dated rows, like daily rates (PAY-2): the
-- latest row on or before a date decides it, and no row means daily pay.

create type public.pay_basis as enum ('fixed', 'daily');

create table public.employee_pay_basis (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  basis public.pay_basis not null,
  start_date date not null,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index employee_pay_basis_one_per_date
  on public.employee_pay_basis (employee_id, start_date) where archived_at is null;

-- A switch starts where a cutoff does, so a cutoff is paid one way only, and
-- an approved or locked cutoff never changes (ADR 0006). Admins only, like
-- rates: scripts load history that predates the rule. Fixed pay is for
-- regulars only, from anyone.
create function public.pay_basis_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.archived_at is not null then
    return new;
  end if;
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated'
     and new.start_date <= (select max(c.period_end) from public.cutoffs c where c.archived_at is null)
     and not exists (
       select 1 from public.cutoffs c
       where c.archived_at is null and c.status = 'open' and c.period_start = new.start_date
     ) then
    raise exception 'A switch starts on the first day of an open cutoff, or after the last cutoff ends.' using errcode = '23514';
  end if;
  if new.basis = 'fixed'
     and (select e.employment_type from public.employees e where e.id = new.employee_id) <> 'regular' then
    raise exception 'Only a regular employee can be on fixed pay.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employee_pay_basis_rules before insert on public.employee_pay_basis
  for each row execute function public.pay_basis_rules();

-- A saved switch never changes; a wrong one is archived (removed) while no
-- approved or locked cutoff has paid with it. One that has stays for good.
create function public.pay_basis_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at') then
    raise exception 'A saved switch can''t be changed. Remove it and add a new one.' using errcode = '42501';
  end if;
  if old.archived_at is not null and new.archived_at is null then
    raise exception 'A removed switch stays removed. Add a new one instead.' using errcode = '42501';
  end if;
  if old.archived_at is null and new.archived_at is not null and exists (
    select 1 from public.payslips p
    join public.cutoffs c on c.id = p.cutoff_id
    where p.employee_id = old.employee_id and p.archived_at is null and c.archived_at is null
      and c.status in ('approved', 'locked') and c.period_start >= old.start_date
      and not exists (
        select 1 from public.employee_pay_basis r
        where r.employee_id = old.employee_id and r.archived_at is null and r.id <> old.id
          and r.start_date > old.start_date and r.start_date <= c.period_start
      )
  ) then
    raise exception 'This switch was used on an approved payslip, so it stays.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employee_pay_basis_touch before update on public.employee_pay_basis
  for each row execute function public.touch_updated_at();
create trigger employee_pay_basis_append_only before update on public.employee_pay_basis
  for each row execute function public.pay_basis_append_only();
create trigger employee_pay_basis_audit after insert or update or delete on public.employee_pay_basis
  for each row execute function public.audit_row();

alter table public.employee_pay_basis enable row level security;
revoke all on public.employee_pay_basis from anon;
revoke delete on public.employee_pay_basis from authenticated;

create policy "view with payroll.view" on public.employee_pay_basis for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "add with payroll.edit" on public.employee_pay_basis for insert to authenticated
  with check ((select public.has_permission('payroll', 'edit')) and created_by = auth.uid());
create policy "archive with payroll.edit" on public.employee_pay_basis for update to authenticated
  using ((select public.has_permission('payroll', 'edit')));

-- A regular on fixed pay stays regular while any cutoff not yet approved, or
-- any day after the last cutoff, pays them that way (PAY-28).
create function public.employee_fixed_pay_stays_regular()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  unsettled date := coalesce(
    (select min(c.period_start) from public.cutoffs c where c.archived_at is null and c.status in ('open', 'in_review')),
    (select max(c.period_end) + 1 from public.cutoffs c where c.archived_at is null),
    '-infinity');
begin
  if old.employment_type = 'regular' and new.employment_type <> 'regular' and exists (
    select 1 from public.employee_pay_basis r
    where r.employee_id = new.id and r.archived_at is null and r.basis = 'fixed'
      and (r.start_date >= unsettled or r.start_date = (
        select max(x.start_date) from public.employee_pay_basis x
        where x.employee_id = new.id and x.archived_at is null and x.start_date <= unsettled))
  ) then
    raise exception 'Switch % back to daily pay first.', new.first_name using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employees_fixed_pay_stays_regular before update of employment_type on public.employees
  for each row execute function public.employee_fixed_pay_stays_regular();

revoke execute on function public.pay_basis_rules(), public.pay_basis_append_only(), public.employee_fixed_pay_stays_regular()
  from public, anon, authenticated;

-- REC-1's delete takes an unused employee's switches with them.
create or replace function public.delete_employee(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('employees', 'delete') then
    raise exception 'You don''t have permission to delete employees.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.employees where id = p_id and archived_at is not null) then
    raise exception 'Archive the employee before deleting them.' using errcode = '42501';
  end if;
  delete from public.employee_rates where employee_id = p_id;
  delete from public.employee_pay_basis where employee_id = p_id;
  delete from public.leave_entitlements where employee_id = p_id;
  delete from public.previous_employer_pay where employee_id = p_id;
  delete from public.deliveries where employee_id = p_id;
  delete from public.employee_personal_details where employee_id = p_id;
  delete from public.employee_private where employee_id = p_id;
  delete from public.employees where id = p_id;
end;
$$;
