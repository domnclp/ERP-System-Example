-- Sex, civil status and the solo parent details now sit in the employee form's
-- Personal information (REC-7), so Employees View reads them and Employees Edit
-- writes them. Deliveries and maternity leave stay with Payroll Approve.

drop policy "view with payroll.approve" on public.employee_personal_details;
drop policy "add with payroll.approve" on public.employee_personal_details;
drop policy "change with payroll.approve" on public.employee_personal_details;

create policy "view with employees.view" on public.employee_personal_details for select to authenticated
  using ((select public.has_permission('employees', 'view')));
create policy "add with employees.edit" on public.employee_personal_details for insert to authenticated
  with check ((select public.has_permission('employees', 'edit')));
create policy "change with employees.edit" on public.employee_personal_details for update to authenticated
  using ((select public.has_permission('employees', 'edit')));
