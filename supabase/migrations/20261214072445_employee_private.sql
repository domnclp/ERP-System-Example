-- REC-3: government ID numbers, home address and birthday are read only with
-- Employees View or Payroll View. Attendance View reads `employees`, so these
-- move to their own table with its own policies, like `employee_personal_details`.

create table public.employee_private (
  employee_id uuid primary key references public.employees(id),
  sss_no text,
  philhealth_no text,
  pagibig_no text,
  tin text,
  birth_date date,
  home_address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.employee_private (employee_id, sss_no, philhealth_no, pagibig_no, tin, birth_date, home_address)
select id, sss_no, philhealth_no, pagibig_no, tin, birth_date, home_address from public.employees;

alter table public.employees
  drop column sss_no,
  drop column philhealth_no,
  drop column pagibig_no,
  drop column tin,
  drop column birth_date,
  drop column home_address;

create trigger employee_private_touch before update on public.employee_private
  for each row execute function public.touch_updated_at();

alter table public.employee_private enable row level security;
revoke all on public.employee_private from anon;
revoke delete on public.employee_private from authenticated;

create policy "view with employees.view or payroll.view" on public.employee_private for select to authenticated
  using ((select public.has_permission('employees', 'view')) or (select public.has_permission('payroll', 'view')));
create policy "add with employees.create or edit" on public.employee_private for insert to authenticated
  with check ((select public.has_permission('employees', 'create')) or (select public.has_permission('employees', 'edit')));
create policy "change with employees.edit" on public.employee_private for update to authenticated
  using ((select public.has_permission('employees', 'edit')));

-- REC-1's delete takes the private row with it.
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
  delete from public.leave_entitlements where employee_id = p_id;
  delete from public.previous_employer_pay where employee_id = p_id;
  delete from public.deliveries where employee_id = p_id;
  delete from public.employee_personal_details where employee_id = p_id;
  delete from public.employee_private where employee_id = p_id;
  delete from public.employees where id = p_id;
end;
$$;
