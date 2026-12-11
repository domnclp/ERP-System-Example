-- Attendance becomes its own module beside Payroll (ACC-5). A new enum value
-- can't be used in the transaction that adds it, so it gets its own migration.
alter type public.app_module add value if not exists 'attendance' after 'payroll';
