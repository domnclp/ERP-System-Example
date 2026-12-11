-- Employment type, and department rates removed (contribution-split ticket 01).
--
-- Every employee is regular, contractual or part-time. Contractual and part-time
-- pay carries no withholding tax and no contributions; regulars go through the
-- withholding table, minimum wage included (the company's rule, PAY-14). That
-- replaces the minimum wage earner flag.
--
-- Every daily rate is now set on the employee (PAY-2). Department rates an
-- employee relied on are copied onto them first, so nobody is left without a
-- rate: a department rate applied wherever no rate of their own had started.

create type public.employment_type as enum ('regular', 'contractual', 'part_time');

alter table public.employees add column employment_type public.employment_type not null default 'regular';
-- Required, with no default: a new employee's type is always chosen.
alter table public.employees alter column employment_type drop default;

alter table public.employees drop column minimum_wage;

insert into public.employee_rates (employee_id, daily_rate, effective_date, created_by)
select e.id, d.daily_rate, d.effective_date, d.created_by
from public.department_rates d
join public.employees e on e.department_id = d.department_id
where d.archived_at is null
  and not exists (
    select 1 from public.employee_rates r
    where r.employee_id = e.id and r.archived_at is null and r.effective_date <= d.effective_date
  );

drop table public.department_rates;
