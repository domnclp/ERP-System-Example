-- Every employee's leave balances for a year in one read, for the December
-- cutoff that pays out unused annual leave (leave-benefit ticket 04). The
-- one-employee leave_balances now reads from it, so the rule stays in one place.
create function public.leave_balances_for_year(p_year int)
returns table (employee_id uuid, kind public.leave_kind, allowed numeric, source text, note text, used integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id,
    k.kind,
    coalesce(le.days, case
      when e.employment_type <> 'regular' then 0
      when e.hire_date is not null and extract(year from e.hire_date) > p_year then 0
      when e.hire_date is not null and extract(year from e.hire_date) = p_year
        then least(s.leave_by_hire_month[extract(month from e.hire_date)::int], k.yearly)
      else k.yearly
    end)::numeric,
    case
      when le.id is not null then 'set'
      when e.employment_type <> 'regular' then 'not_regular'
      when e.hire_date is not null and extract(year from e.hire_date) >= p_year then 'hire_month'
      else 'yearly'
    end,
    le.note,
    coalesce(u.days, 0)::integer
  from public.employees e
  cross join public.payroll_settings s
  cross join lateral (values
    ('annual'::public.leave_kind, 'leave', s.leave_annual_days),
    ('sick'::public.leave_kind, 'sick_leave', s.leave_sick_days)
  ) as k(kind, status, yearly)
  left join public.leave_entitlements le
    on le.employee_id = e.id and le.year = p_year and le.kind = k.kind and le.archived_at is null
  left join lateral (
    select count(*) as days from public.attendance_days a
    where a.employee_id = e.id and a.archived_at is null and a.status::text = k.status
      and a.work_date between make_date(p_year, 1, 1) and make_date(p_year, 12, 31)
  ) u on true;
$$;

revoke execute on function public.leave_balances_for_year from public, anon;
grant execute on function public.leave_balances_for_year to authenticated;

create or replace function public.leave_balances(p_employee uuid, p_year int)
returns table (kind public.leave_kind, allowed numeric, source text, note text, used integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select b.kind, b.allowed, b.source, b.note, b.used
  from public.leave_balances_for_year(p_year) b
  where b.employee_id = p_employee;
$$;
