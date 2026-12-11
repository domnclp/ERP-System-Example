-- Accounts, roles, permissions, and the employee records they protect.
-- Access is enforced here with Row Level Security (Docs_MD/adr/0001).
-- People and records are archived, never deleted (Docs_MD/adr/0003).

-- ---------------------------------------------------------------------------
-- Vocabulary
-- ---------------------------------------------------------------------------

create type public.app_module as enum (
  'employees', 'payroll', 'inventory', 'maintenance', 'documents', 'audit', 'users'
);

create type public.app_action as enum (
  'view', 'create', 'edit', 'delete', 'approve', 'export'
);

create type public.employee_status as enum ('active', 'on_leave', 'resigned');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index departments_name_active on public.departments (lower(name)) where archived_at is null;

create table public.employee_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index employee_types_name_active on public.employee_types (lower(name)) where archived_at is null;

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_no text not null unique,
  first_name text not null,
  middle_name text,
  last_name text not null,
  department_id uuid references public.departments (id),
  employee_type_id uuid references public.employee_types (id),
  position text,
  hire_date date,
  status public.employee_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  description text,
  -- The Super Admin role implicitly has every permission and can't be edited away.
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index roles_name_active on public.roles (lower(name)) where archived_at is null;
create unique index roles_single_super_admin on public.roles (is_super_admin) where is_super_admin;

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  module public.app_module not null,
  action public.app_action not null,
  primary key (role_id, module, action)
);

-- One row per person who may sign in. Created only by the Super Admin (adr/0004).
create table public.admin_accounts (
  user_id uuid primary key references auth.users (id),
  email text not null unique,
  display_name text not null,
  role_id uuid not null references public.roles (id),
  -- Every admin except the Owner (and the Super Admin, if not on payroll) is an employee.
  employee_id uuid unique references public.employees (id),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

-- A permission given to one admin on top of their role.
create table public.permission_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.admin_accounts (user_id),
  module public.app_module not null,
  action public.app_action not null,
  expires_at timestamptz,
  granted_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Permission checks
-- ---------------------------------------------------------------------------

-- True only for a signed-in, non-archived admin who has passed the
-- authenticator code (aal2) and holds the permission via role or grant.
create function public.has_permission(p_module public.app_module, p_action public.app_action)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (
      select 1
      from public.admin_accounts a
      join public.roles r on r.id = a.role_id
      where a.user_id = auth.uid()
        and a.archived_at is null
        and r.archived_at is null
        and (
          r.is_super_admin
          or exists (
            select 1 from public.role_permissions rp
            where rp.role_id = r.id and rp.module = p_module and rp.action = p_action
          )
          or exists (
            select 1 from public.permission_grants g
            where g.user_id = a.user_id
              and g.module = p_module
              and g.action = p_action
              and g.archived_at is null
              and (g.expires_at is null or g.expires_at > now())
          )
        )
    );
$$;

create function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (
      select 1
      from public.admin_accounts a
      join public.roles r on r.id = a.role_id
      where a.user_id = auth.uid()
        and a.archived_at is null
        and r.is_super_admin
    );
$$;

-- Everything the signed-in admin may do, for showing and hiding UI.
create function public.my_permissions()
returns table (module public.app_module, action public.app_action)
language sql
stable
security definer
set search_path = ''
as $$
  select m.module, ac.action
  from unnest(enum_range(null::public.app_module)) as m (module)
  cross join unnest(enum_range(null::public.app_action)) as ac (action)
  where public.has_permission(m.module, ac.action);
$$;

-- The signed-in person's own account, readable before the authenticator
-- step so the app can tell "not invited" and "archived" apart.
create function public.my_account()
returns table (
  user_id uuid,
  email text,
  display_name text,
  role_name text,
  is_super_admin boolean,
  archived boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, a.email, a.display_name, r.name, r.is_super_admin, a.archived_at is not null
  from public.admin_accounts a
  join public.roles r on r.id = a.role_id
  where a.user_id = auth.uid();
$$;

revoke execute on function public.has_permission, public.is_super_admin, public.my_permissions, public.my_account from public, anon;
grant execute on function public.has_permission, public.is_super_admin, public.my_permissions, public.my_account to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Archiving needs the module's Delete permission; any other change needs Edit.
-- Trusted server code (seed, service role) is not checked.
create function public.enforce_edit_or_archive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.app_module := tg_argv[0]::public.app_module;
  archive_changed boolean := (old.archived_at is null) <> (new.archived_at is null);
  other_changed boolean :=
    (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at');
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  if archive_changed and not public.has_permission(m, 'delete') then
    raise exception 'You don''t have permission to archive this.' using errcode = '42501';
  end if;
  if other_changed and not public.has_permission(m, 'edit') then
    raise exception 'You don''t have permission to edit this.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- The Super Admin role can't be archived or demoted, and no second one can be made.
create function public.protect_super_admin_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_super_admin and (not new.is_super_admin or new.archived_at is not null) then
    raise exception 'The Super Admin role can''t be archived or changed.' using errcode = '42501';
  end if;
  if new.is_super_admin and not old.is_super_admin then
    raise exception 'Only one Super Admin role can exist.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- There must always be at least one active Super Admin account.
create function public.keep_one_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.admin_accounts a
    join public.roles r on r.id = a.role_id
    where r.is_super_admin and a.archived_at is null
  ) then
    raise exception 'At least one active Super Admin is required.' using errcode = '42501';
  end if;
  return null;
end;
$$;

create trigger departments_touch before update on public.departments
  for each row execute function public.touch_updated_at();
create trigger employee_types_touch before update on public.employee_types
  for each row execute function public.touch_updated_at();
create trigger employees_touch before update on public.employees
  for each row execute function public.touch_updated_at();
create trigger roles_touch before update on public.roles
  for each row execute function public.touch_updated_at();
create trigger admin_accounts_touch before update on public.admin_accounts
  for each row execute function public.touch_updated_at();

create trigger departments_guard before update on public.departments
  for each row execute function public.enforce_edit_or_archive('employees');
create trigger employee_types_guard before update on public.employee_types
  for each row execute function public.enforce_edit_or_archive('employees');
create trigger employees_guard before update on public.employees
  for each row execute function public.enforce_edit_or_archive('employees');
create trigger roles_guard before update on public.roles
  for each row execute function public.enforce_edit_or_archive('users');
create trigger admin_accounts_guard before update on public.admin_accounts
  for each row execute function public.enforce_edit_or_archive('users');
create trigger permission_grants_guard before update on public.permission_grants
  for each row execute function public.enforce_edit_or_archive('users');

create trigger roles_protect_super before update on public.roles
  for each row execute function public.protect_super_admin_role();
create constraint trigger admin_accounts_keep_super after update on public.admin_accounts
  deferrable initially deferred
  for each row execute function public.keep_one_super_admin();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.departments enable row level security;
alter table public.employee_types enable row level security;
alter table public.employees enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.admin_accounts enable row level security;
alter table public.permission_grants enable row level security;

-- Anonymous visitors get nothing, and nobody hard-deletes people or accounts.
revoke all on public.departments, public.employee_types, public.employees, public.roles,
  public.role_permissions, public.admin_accounts, public.permission_grants from anon;
revoke delete on public.departments, public.employee_types, public.employees, public.roles,
  public.admin_accounts, public.permission_grants from authenticated;

-- Departments, employee types, employees: the employees module.
create policy "view with employees.view" on public.departments for select to authenticated
  using (public.has_permission('employees', 'view'));
create policy "add with employees.create" on public.departments for insert to authenticated
  with check (public.has_permission('employees', 'create'));
create policy "change with employees.edit or archive" on public.departments for update to authenticated
  using (public.has_permission('employees', 'edit') or public.has_permission('employees', 'delete'));

create policy "view with employees.view" on public.employee_types for select to authenticated
  using (public.has_permission('employees', 'view'));
create policy "add with employees.create" on public.employee_types for insert to authenticated
  with check (public.has_permission('employees', 'create'));
create policy "change with employees.edit or archive" on public.employee_types for update to authenticated
  using (public.has_permission('employees', 'edit') or public.has_permission('employees', 'delete'));

create policy "view with employees.view" on public.employees for select to authenticated
  using (public.has_permission('employees', 'view'));
create policy "add with employees.create" on public.employees for insert to authenticated
  with check (public.has_permission('employees', 'create'));
create policy "change with employees.edit or archive" on public.employees for update to authenticated
  using (public.has_permission('employees', 'edit') or public.has_permission('employees', 'delete'));

-- Roles and their permissions: the users module.
create policy "view with users.view" on public.roles for select to authenticated
  using (public.has_permission('users', 'view'));
create policy "add with users.create" on public.roles for insert to authenticated
  with check (public.has_permission('users', 'create') and not is_super_admin);
create policy "change with users.edit or archive" on public.roles for update to authenticated
  using (public.has_permission('users', 'edit') or public.has_permission('users', 'delete'));

create policy "view with users.view" on public.role_permissions for select to authenticated
  using (public.has_permission('users', 'view'));
create policy "add with users.edit" on public.role_permissions for insert to authenticated
  with check (public.has_permission('users', 'edit'));
create policy "remove with users.edit" on public.role_permissions for delete to authenticated
  using (public.has_permission('users', 'edit'));

-- Accounts: users module, plus everyone can read their own row.
create policy "view own or with users.view" on public.admin_accounts for select to authenticated
  using (user_id = auth.uid() or public.has_permission('users', 'view'));
create policy "add with users.create" on public.admin_accounts for insert to authenticated
  with check (public.has_permission('users', 'create'));
create policy "change with users.edit or archive" on public.admin_accounts for update to authenticated
  using (public.has_permission('users', 'edit') or public.has_permission('users', 'delete'));

create policy "view own or with users.view" on public.permission_grants for select to authenticated
  using (user_id = auth.uid() or public.has_permission('users', 'view'));
create policy "add with users.edit" on public.permission_grants for insert to authenticated
  with check (public.has_permission('users', 'edit'));
create policy "change with users.edit or archive" on public.permission_grants for update to authenticated
  using (public.has_permission('users', 'edit') or public.has_permission('users', 'delete'));
