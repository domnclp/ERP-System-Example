-- The two starter roles (ACC-7), so the cloud project has them too. They used
-- to come only from seed.sql, which never runs in the cloud: without a Super
-- Admin role nobody could be given access. Existing roles are left as they are.

insert into public.roles (id, name, description, is_super_admin) values
  ('00000000-0000-4000-a000-000000000001', 'Super Admin', 'Full access. Creates accounts and roles.', true),
  ('00000000-0000-4000-a000-000000000002', 'Admin', 'Manages employee records and prepares payroll.', false)
on conflict (id) do nothing;

-- Starter Admin: employees view/create/edit/archive, payroll view/create/edit.
-- Approving and exporting payroll stay with the Super Admin.
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-000000000002', 'employees', 'view'),
  ('00000000-0000-4000-a000-000000000002', 'employees', 'create'),
  ('00000000-0000-4000-a000-000000000002', 'employees', 'edit'),
  ('00000000-0000-4000-a000-000000000002', 'employees', 'delete'),
  ('00000000-0000-4000-a000-000000000002', 'payroll', 'view'),
  ('00000000-0000-4000-a000-000000000002', 'payroll', 'create'),
  ('00000000-0000-4000-a000-000000000002', 'payroll', 'edit')
on conflict do nothing;
