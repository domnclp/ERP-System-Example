-- The employee number is AEP-<year of hiring>-<n>, for example AEP-2019-001
-- (REC-6, Super Admin, 2026-11-21). n counts up inside each year, archived
-- employees included. It still never changes.

-- A new employee gets the next number for the year of their hire date (today's
-- year when there is none). The lock makes two saves at once take turns.
drop function public.next_employee_no() cascade;

create function public.next_employee_no(p_hire date)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_year text := extract(year from coalesce(p_hire, (now() at time zone 'Asia/Manila')::date))::int::text;
begin
  perform pg_advisory_xact_lock(hashtext('public.employees.employee_no'));
  return 'AEP-' || v_year || '-' || lpad((
    select coalesce(max(substring(e.employee_no from '^AEP-' || v_year || '-(\d+)$')::int), 0) + 1
    from public.employees e
  )::text, 3, '0');
end;
$$;

revoke execute on function public.next_employee_no(date) from public, anon;
grant execute on function public.next_employee_no(date) to authenticated;

-- The default is an empty marker so inserts need not send a number; the trigger
-- fills it. A number sent on purpose (the seed, tests) is kept.
alter table public.employees alter column employee_no set default '';

create function public.employee_number_given()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.employee_no = '' then
    new.employee_no := public.next_employee_no(new.hire_date);
  end if;
  return new;
end;
$$;

create trigger employees_number_given before insert on public.employees
  for each row execute function public.employee_number_given();

-- Renumber everyone already saved, oldest hire first within each year.
alter table public.employees disable trigger employees_number_fixed;
update public.employees e
  set employee_no = 'AEP-' || r.y || '-' || lpad(r.n::text, 3, '0')
  from (
    select id,
           extract(year from coalesce(hire_date, (created_at at time zone 'Asia/Manila')::date))::int::text as y,
           row_number() over (
             partition by extract(year from coalesce(hire_date, (created_at at time zone 'Asia/Manila')::date))
             order by coalesce(hire_date, (created_at at time zone 'Asia/Manila')::date), created_at, id) as n
    from public.employees
  ) r
  where e.id = r.id and e.employee_no !~ '^AEP-';
alter table public.employees enable trigger employees_number_fixed;
