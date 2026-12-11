-- Employee information is job designation and department only (Super Admin, 2026-10-24).
-- "Position" is renamed to "job designation", and employee types are removed. No real
-- data exists yet (SYS-6, SYS-9), so dropping the table loses nothing; pay rules will
-- hang off the department and the employee instead.

alter table public.employees rename column position to job_designation;

alter table public.employees drop column employee_type_id;
drop table public.employee_types;
