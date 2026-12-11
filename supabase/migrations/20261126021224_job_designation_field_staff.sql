-- The Field staff mark on job designations (REC-2). Employees whose designation
-- is marked are field staff. Employees Edit changes it, under the same RLS
-- policy and guard triggers as a rename. Changing it leaves saved days alone.

alter table public.job_designations add column field_staff boolean not null default false;

-- Logistics › Driver and Logistics › Liaison Officer start marked.
update public.job_designations j set field_staff = true
from public.departments d
where d.id = j.department_id and d.name = 'Logistics' and j.name in ('Driver', 'Liaison Officer') and j.archived_at is null;
