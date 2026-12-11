-- Overtime pay (payslip-pdf ticket 01, PAY-11): approved overtime hours ×
-- the hourly rate × this percent. 125% is DOLE's rate for overtime on an
-- ordinary day; rest-day and holiday rates are still open (PAY-5). Payroll
-- Edit changes it through the existing payroll_settings policies.
alter table public.payroll_settings
  add column overtime_percent numeric(5, 2) not null default 125
    constraint payroll_settings_overtime_percent check (overtime_percent between 100 and 300);
