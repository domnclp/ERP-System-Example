-- Departments and job designations (REC-2, REC-5). The system comes with the
-- company's 9 departments, each with its list of job designations. Every
-- employee has a department and a designation from that department's list.

create table public.job_designations (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  -- Lets employees reference both, so a designation from another department is refused.
  constraint job_designations_id_department unique (id, department_id)
);
create unique index job_designations_name_active on public.job_designations (department_id, lower(name)) where archived_at is null;

create trigger job_designations_touch before update on public.job_designations
  for each row execute function public.touch_updated_at();
create trigger job_designations_guard before update on public.job_designations
  for each row execute function public.enforce_edit_or_archive('employees');

-- RLS follows departments. Delete is revoked (ADR 0003).
alter table public.job_designations enable row level security;
revoke all on public.job_designations from anon;
revoke delete on public.job_designations from authenticated;
create policy "view with employees.view" on public.job_designations for select to authenticated
  using ((select public.has_permission('employees', 'view')) or (select public.has_permission('payroll', 'view')));
create policy "add with employees.create" on public.job_designations for insert to authenticated
  with check ((select public.has_permission('employees', 'create')));
create policy "change with employees.edit or archive" on public.job_designations for update to authenticated
  using (((select public.has_permission('employees', 'edit')) or (select public.has_permission('employees', 'delete'))));

-- The 9 departments, with fixed ids. An active department of the same name is reused.
create temporary table company_departments (id uuid, name text);
insert into company_departments values
  ('00000000-0000-4000-b000-000000000001', 'Logistics'),
  ('00000000-0000-4000-b000-000000000002', 'Finance and Accounting'),
  ('00000000-0000-4000-b000-000000000003', 'Sales'),
  ('00000000-0000-4000-b000-000000000004', 'Fabrication'),
  ('00000000-0000-4000-b000-000000000005', 'Operations'),
  ('00000000-0000-4000-b000-000000000006', 'Inventory'),
  ('00000000-0000-4000-b000-000000000007', 'Printing'),
  ('00000000-0000-4000-b000-000000000008', 'Production'),
  ('00000000-0000-4000-b000-000000000009', 'Construction');

-- One at a time, so each new department takes the next unused colour. If
-- another department already has the fixed id, the new one gets a fresh id.
do $$
declare
  c record;
begin
  for c in select * from company_departments order by id loop
    insert into public.departments (id, name)
    select case when exists (select 1 from public.departments d where d.id = c.id) then gen_random_uuid() else c.id end, c.name
    where not exists (select 1 from public.departments d where d.archived_at is null and lower(d.name) = lower(c.name));
  end loop;
end;
$$;

-- Each department's designations, with fixed ids: b100-…DK is department D's Kth.
insert into public.job_designations (id, department_id, name)
select j.id::uuid, d.id, j.name
from (values
  ('00000000-0000-4000-b100-000000000011', 'Logistics', 'Logistics Head'),
  ('00000000-0000-4000-b100-000000000012', 'Logistics', 'Logistics Assistant'),
  ('00000000-0000-4000-b100-000000000013', 'Logistics', 'Driver'),
  ('00000000-0000-4000-b100-000000000014', 'Logistics', 'Liaison Officer'),
  ('00000000-0000-4000-b100-000000000021', 'Finance and Accounting', 'Finance Head'),
  ('00000000-0000-4000-b100-000000000022', 'Finance and Accounting', 'Finance Assistant'),
  ('00000000-0000-4000-b100-000000000031', 'Sales', 'Sales Manager'),
  ('00000000-0000-4000-b100-000000000032', 'Sales', 'Senior Document Processor'),
  ('00000000-0000-4000-b100-000000000033', 'Sales', 'Document Processor'),
  ('00000000-0000-4000-b100-000000000034', 'Sales', 'Bidding Officer'),
  ('00000000-0000-4000-b100-000000000041', 'Fabrication', 'Fabrication Head'),
  ('00000000-0000-4000-b100-000000000042', 'Fabrication', 'Fabricator'),
  ('00000000-0000-4000-b100-000000000043', 'Fabrication', 'Welder'),
  ('00000000-0000-4000-b100-000000000051', 'Operations', 'Operations Manager'),
  ('00000000-0000-4000-b100-000000000052', 'Operations', 'Operations Assistant Manager'),
  ('00000000-0000-4000-b100-000000000053', 'Operations', 'Helper'),
  ('00000000-0000-4000-b100-000000000054', 'Operations', 'Laborer'),
  ('00000000-0000-4000-b100-000000000055', 'Operations', 'Maintenance'),
  ('00000000-0000-4000-b100-000000000061', 'Inventory', 'Inventory Manager'),
  ('00000000-0000-4000-b100-000000000071', 'Printing', 'Printing Head'),
  ('00000000-0000-4000-b100-000000000072', 'Printing', 'Layout Artist'),
  ('00000000-0000-4000-b100-000000000073', 'Printing', 'Printing Operator'),
  ('00000000-0000-4000-b100-000000000081', 'Production', 'Production Head'),
  ('00000000-0000-4000-b100-000000000082', 'Production', 'Procurement Head'),
  ('00000000-0000-4000-b100-000000000083', 'Production', 'Project Coordinator'),
  ('00000000-0000-4000-b100-000000000084', 'Production', 'Sewing'),
  ('00000000-0000-4000-b100-000000000091', 'Construction', 'Mason'),
  ('00000000-0000-4000-b100-000000000092', 'Construction', 'Painter')
) as j (id, department, name)
join public.departments d on d.archived_at is null and lower(d.name) = lower(j.department);

-- Draft departments not on the list are archived when no employee uses them.
update public.departments d
set archived_at = now()
where d.archived_at is null
  and lower(d.name) not in (select lower(name) from company_departments)
  and not exists (select 1 from public.employees e where e.department_id = d.id);
drop table company_departments;

-- Every employee needs a department and a job designation before the columns are required.
do $$
declare
  missing text;
begin
  select string_agg(employee_no, ', ' order by employee_no) into missing
    from public.employees where department_id is null;
  if missing is not null then
    raise exception 'Give these employees a department first: %.', missing;
  end if;
  select string_agg(employee_no, ', ' order by employee_no) into missing
    from public.employees where trim(coalesce(job_designation, '')) = '';
  if missing is not null then
    raise exception 'Give these employees a job designation first: %.', missing;
  end if;
end;
$$;

-- Old text with no match in the employee's department becomes a designation there.
insert into public.job_designations (department_id, name)
select distinct on (e.department_id, lower(trim(e.job_designation))) e.department_id, trim(e.job_designation)
from public.employees e
where not exists (
  select 1 from public.job_designations j
  where j.department_id = e.department_id and j.archived_at is null and lower(j.name) = lower(trim(e.job_designation))
)
order by e.department_id, lower(trim(e.job_designation)), e.created_at;

alter table public.employees add column job_designation_id uuid;
update public.employees e
set job_designation_id = j.id
from public.job_designations j
where j.department_id = e.department_id and j.archived_at is null and lower(j.name) = lower(trim(e.job_designation));

alter table public.employees
  alter column department_id set not null,
  alter column job_designation_id set not null,
  add constraint employees_job_designation_in_department
    foreign key (job_designation_id, department_id) references public.job_designations (id, department_id),
  drop column job_designation;
create index employees_job_designation_id on public.employees (job_designation_id);

-- An archived designation can't be newly picked. An employee already holding one keeps it.
create function public.employee_designation_active()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' or new.job_designation_id is distinct from old.job_designation_id)
     and exists (select 1 from public.job_designations where id = new.job_designation_id and archived_at is not null) then
    raise exception 'That job designation is archived. Pick another from the department''s list.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employees_designation_active before insert or update of job_designation_id on public.employees
  for each row execute function public.employee_designation_active();
