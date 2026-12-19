-- REC-9: a copy of one employee's record is recorded as a download (REC-3),
-- with whose it was. It needs Employees View and Payroll View, not Payroll
-- Export. Its period is January 1 of the print year. The checks compare text
-- because a new enum value can't be used in the transaction that adds it.

alter type public.report_kind add value 'employee_record';

alter table public.report_downloads
  drop constraint report_downloads_employee,
  add constraint report_downloads_employee check ((report::text in ('payslip', 'employee_record')) = (employee_id is not null));

create policy "add an employee record with employees.view and payroll.view" on public.report_downloads for insert to authenticated
  with check (
    report::text = 'employee_record'
    and (select public.has_permission('employees', 'view'))
    and (select public.has_permission('payroll', 'view'))
  );
