-- Fifteen starter roles named after the heads and office staff (ACC-7), so the
-- Super Admin doesn't build each by hand. They start with no permissions. A
-- designation never sets anyone's role; the Super Admin gives a role to an account.
-- No conflict target, so an active role of the same name (roles_name_active) is left alone too.

insert into public.roles (id, name) values
  ('00000000-0000-4000-a000-000000000003', 'Logistics Head'),
  ('00000000-0000-4000-a000-000000000004', 'Logistics Assistant'),
  ('00000000-0000-4000-a000-000000000005', 'Finance Head'),
  ('00000000-0000-4000-a000-000000000006', 'Finance Assistant'),
  ('00000000-0000-4000-a000-000000000007', 'Sales Manager'),
  ('00000000-0000-4000-a000-000000000008', 'Senior Document Processor'),
  ('00000000-0000-4000-a000-000000000009', 'Document Processor'),
  ('00000000-0000-4000-a000-000000000010', 'Bidding Officer'),
  ('00000000-0000-4000-a000-000000000011', 'Fabrication Head'),
  ('00000000-0000-4000-a000-000000000012', 'Operations Manager'),
  ('00000000-0000-4000-a000-000000000013', 'Operations Assistant Manager'),
  ('00000000-0000-4000-a000-000000000014', 'Inventory Manager'),
  ('00000000-0000-4000-a000-000000000015', 'Production Head'),
  ('00000000-0000-4000-a000-000000000016', 'Procurement Head'),
  ('00000000-0000-4000-a000-000000000017', 'Project Coordinator')
on conflict do nothing;
