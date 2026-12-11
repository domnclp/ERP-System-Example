-- REC-1, ACC-5, ACC-10 (adr/0003; changed 2026-11-27, Super Admin): unused
-- departments and roles can be deleted without archiving them first, and the
-- Super Admin can delete any archived account.

-- A department no employee belongs to, active or archived: the employees
-- foreign keys refuse it otherwise. Its job designations go with it.
alter table public.job_designations
  drop constraint job_designations_department_id_fkey,
  add constraint job_designations_department_id_fkey
    foreign key (department_id) references public.departments (id) on delete cascade;
grant delete on public.departments to authenticated;
create policy "delete with employees.delete" on public.departments for delete to authenticated
  using ((select public.has_permission('employees', 'delete')));

-- Any role no account holds (the foreign key refuses a held one). The Super
-- Admin role stays.
drop policy "delete archived with super admin" on public.roles;
create policy "delete with super admin" on public.roles for delete to authenticated
  using ((select public.is_super_admin()) and not roles.is_super_admin);

-- An account that did things can't lose its row: history names the person
-- through it. Deleting it marks the row, gives up its email, role and employee
-- record, and Supabase Auth soft-deletes the sign-in.
alter table public.admin_accounts
  add column deleted_at timestamptz,
  alter column role_id drop not null,
  add constraint admin_accounts_deleted check (
    case
      when deleted_at is null then role_id is not null
      else archived_at is not null and role_id is null and employee_id is null
    end);

create function public.guard_deleted_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.deleted_at is not null then
    raise exception 'This account was deleted.' using errcode = '42501';
  end if;
  if new.deleted_at is null then
    return new;
  end if;
  if old.archived_at is null then
    raise exception 'Archive the account before deleting it.' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' and not public.is_super_admin() then
    raise exception 'Only the Super Admin can delete accounts.' using errcode = '42501';
  end if;
  if exists (select 1 from public.employer e where old.user_id in (e.approved_by, e.prepared_by)) then
    raise exception 'Choose another signatory on the Employer page first.' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger admin_accounts_deleted_guard before update on public.admin_accounts
  for each row execute function public.guard_deleted_account();
