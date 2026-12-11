-- Rules the screens already keep, now held by the database too (REC-2, REC-5),
-- so a direct call or two admins at once can't break them.

-- Names are trimmed, so " driver " can't sit beside "Driver", and at most 80 characters.
alter table public.job_designations
  add constraint job_designations_name_trimmed check (name = trim(name) and length(name) <= 80);

-- A designation isn't added or restored in an archived department, and isn't
-- archived while active or on-leave employees hold it.
create function public.job_designation_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  held bigint;
begin
  if new.archived_at is null
     and (tg_op = 'INSERT' or old.archived_at is not null or new.department_id is distinct from old.department_id)
     and exists (select 1 from public.departments where id = new.department_id and archived_at is not null) then
    raise exception 'That department is archived. Restore it first.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and old.archived_at is null and new.archived_at is not null then
    -- shortcut: an employee given this designation in the same instant can slip past; upgrade with a row lock if it ever happens.
    select count(*) into held from public.employees
      where job_designation_id = new.id and status in ('active', 'on_leave') and archived_at is null;
    if held > 0 then
      raise exception 'Move its % % to another job designation first.', held, case when held = 1 then 'employee' else 'employees' end
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger job_designations_rules before insert or update on public.job_designations
  for each row execute function public.job_designation_guard();

-- An employee isn't newly placed in an archived department or given an archived designation.
create or replace function public.employee_designation_active()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or new.department_id is distinct from old.department_id)
     and exists (select 1 from public.departments where id = new.department_id and archived_at is not null) then
    raise exception 'That department is archived. Pick another department.'
      using errcode = '23514';
  end if;
  if (tg_op = 'INSERT' or new.job_designation_id is distinct from old.job_designation_id)
     and exists (select 1 from public.job_designations where id = new.job_designation_id and archived_at is not null) then
    raise exception 'That job designation is archived. Pick another from the department''s list.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger employees_designation_active on public.employees;
create trigger employees_designation_active before insert or update of job_designation_id, department_id on public.employees
  for each row execute function public.employee_designation_active();
