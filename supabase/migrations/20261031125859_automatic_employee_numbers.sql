-- Employee numbers are given by the database and never change (REC-6, Super Admin,
-- 2026-10-31). Attendance CSVs match people by number, so a changed number
-- would break an import.

-- A new employee gets the next EMP-####: the highest in use, archived
-- employees included, plus one. The lock makes two saves at once take turns,
-- so they can't get the same number. The seed and db:scale still give their
-- own fixed numbers.
create function public.next_employee_no()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_next text;
begin
  perform pg_advisory_xact_lock(hashtext('public.employees.employee_no'));
  select 'EMP-' || lpad((coalesce(max(substring(e.employee_no from '^EMP-(\d+)$')::int), 0) + 1)::text, 4, '0')
    into v_next
    from public.employees e;
  return v_next;
end;
$$;

revoke execute on function public.next_employee_no() from public, anon;
grant execute on function public.next_employee_no() to authenticated;

alter table public.employees alter column employee_no set default public.next_employee_no();

create function public.employee_number_fixed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.employee_no is distinct from old.employee_no then
    raise exception 'An employee number never changes.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger employees_number_fixed before update on public.employees
  for each row execute function public.employee_number_fixed();
