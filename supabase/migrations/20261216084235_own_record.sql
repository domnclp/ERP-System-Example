-- Nobody changes their own record or its pay, the Super Admin included (ACC-3,
-- security week ticket 10). Attendance days already refuse it
-- (20261126014448_no_own_attendance). Trusted code (the terminal, seeds, the
-- secret-key client) runs without a signed-in admin and isn't blocked.
--
-- The legacy overtime table is left out: admins only read it, and the trigger
-- that archives its rows when a cutoff reopens archives everyone's at once.

-- Refuses a write whose old or new row belongs to the signed-in admin's own
-- record. tg_argv[0] names the column that holds the employee; tg_argv[1] is
-- the module to ask another admin for.
create function public.not_own_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  own uuid;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  own := public.own_employee_id();
  if own is not null and (
    (to_jsonb(new) ->> tg_argv[0])::uuid = own
    or (tg_op = 'UPDATE' and (to_jsonb(old) ->> tg_argv[0])::uuid = own)
  ) then
    raise exception 'You can''t change your own pay or employee record. Ask another admin with % access.', tg_argv[1]
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.not_own_record() from public, anon, authenticated;

-- Named "a_not_own" so they run before each table's other guards, and this
-- sentence wins.
create trigger adjustments_a_not_own before insert or update on public.adjustments
  for each row execute function public.not_own_record('employee_id', 'Payroll');
create trigger cash_advances_a_not_own before insert or update on public.cash_advances
  for each row execute function public.not_own_record('employee_id', 'Payroll');
create trigger employee_rates_a_not_own before insert or update on public.employee_rates
  for each row execute function public.not_own_record('employee_id', 'Payroll');
create trigger employee_pay_basis_a_not_own before insert or update on public.employee_pay_basis
  for each row execute function public.not_own_record('employee_id', 'Payroll');
create trigger leave_entitlements_a_not_own before insert or update on public.leave_entitlements
  for each row execute function public.not_own_record('employee_id', 'Payroll');
create trigger previous_employer_pay_a_not_own before insert or update on public.previous_employer_pay
  for each row execute function public.not_own_record('employee_id', 'Payroll');
create trigger government_loans_a_not_own before insert or update on public.government_loans
  for each row execute function public.not_own_record('employee_id', 'Payroll');
create trigger maternity_leave_periods_a_not_own before insert or update on public.maternity_leave_periods
  for each row execute function public.not_own_record('employee_id', 'Payroll');
create trigger confidential_leave_extensions_a_not_own before insert or update on public.confidential_leave_extensions
  for each row execute function public.not_own_record('employee_id', 'Payroll');
create trigger deliveries_a_not_own before insert or update on public.deliveries
  for each row execute function public.not_own_record('employee_id', 'Payroll');

create trigger employees_a_not_own before insert or update on public.employees
  for each row execute function public.not_own_record('id', 'Employees');
create trigger employee_personal_details_a_not_own before insert or update on public.employee_personal_details
  for each row execute function public.not_own_record('employee_id', 'Employees');
create trigger employee_private_a_not_own before insert or update on public.employee_private
  for each row execute function public.not_own_record('employee_id', 'Employees');

-- Only the Super Admin links an account to its employee record, and never
-- their own (ACC-3). The Recovery Super Admin links the everyday Super Admin's
-- record once, at go-live. Otherwise they could create a record with a high
-- rate, or unlink, edit and link again.
create or replace function public.admin_accounts_employee_super_only()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  was uuid;
begin
  if tg_op = 'UPDATE' then
    was := old.employee_id;
  end if;
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' and new.employee_id is distinct from was then
    if not public.is_super_admin() then
      raise exception 'Only the Super Admin can change an account''s employee record.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and old.user_id = auth.uid() then
      raise exception 'You can''t change your own account''s employee record. Ask another Super Admin.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
