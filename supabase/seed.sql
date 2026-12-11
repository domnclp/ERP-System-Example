-- Local development data only. Never run against the cloud project.
-- Every name and number here is fake. Accounts are added by scripts/dev-accounts.mjs.

-- Roles: the Super Admin and Admin roles come from a migration
-- (20261024100000_starter_roles.sql), so the cloud has them too.

-- Departments and job designations come from a migration
-- (20261125064257_job_designations.sql), with fixed ids.

-- 10 fake employees covering each pay case: office staff, laborers, helpers, drivers,
-- one on leave (AEP-2023-002) and one separated (AEP-2020-001). AEP-2021-002 is linked to the
-- local Admin test account.
insert into public.employees (id, employee_no, first_name, middle_name, last_name, department_id, job_designation_id, hire_date, status, employment_type, separated_on, separation_reason) values
  ('00000000-0000-4000-d000-000000000001', 'AEP-2021-002', 'Maria', 'Reyes', 'Santos', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-b100-000000000022', '2021-03-15', 'active', 'regular', null, null),
  ('00000000-0000-4000-d000-000000000002', 'AEP-2020-002', 'Jose', 'Cruz', 'Bautista', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-b100-000000000021', '2020-07-01', 'active', 'regular', null, null),
  ('00000000-0000-4000-d000-000000000003', 'AEP-2023-001', 'Ana', 'Lim', 'Garcia', '00000000-0000-4000-b000-000000000003', '00000000-0000-4000-b100-000000000033', '2023-01-09', 'active', 'regular', null, null),
  ('00000000-0000-4000-d000-000000000007', 'AEP-2023-002', 'Liza', 'Ramos', 'Castillo', '00000000-0000-4000-b000-000000000008', '00000000-0000-4000-b100-000000000083', '2023-06-26', 'on_leave', 'regular', null, null),
  ('00000000-0000-4000-d000-000000000008', 'AEP-2022-001', 'Paolo', 'Navarro', 'Flores', '00000000-0000-4000-b000-000000000005', '00000000-0000-4000-b100-000000000054', '2022-02-14', 'active', 'project_based', null, null),
  ('00000000-0000-4000-d000-000000000009', 'AEP-2021-003', 'Edgar', 'Salazar', 'Rivera', '00000000-0000-4000-b000-000000000005', '00000000-0000-4000-b100-000000000054', '2021-08-30', 'active', 'regular', null, null),
  ('00000000-0000-4000-d000-000000000012', 'AEP-2020-001', 'Arnel', 'Valdez', 'Soriano', '00000000-0000-4000-b000-000000000005', '00000000-0000-4000-b100-000000000053', '2020-04-27', 'separated', 'regular', '2026-09-02', 'resigned'),
  ('00000000-0000-4000-d000-000000000014', 'AEP-2018-001', 'Ricardo', 'Mercado', 'Tolentino', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000013', '2018-06-18', 'active', 'regular', null, null),
  ('00000000-0000-4000-d000-000000000015', 'AEP-2021-001', 'Danilo', 'Fernandez', 'Lopez', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000013', '2021-02-01', 'active', 'regular', null, null),
  ('00000000-0000-4000-d000-000000000018', 'AEP-2022-002', 'Joel', 'Morales', 'Hernandez', '00000000-0000-4000-b000-000000000005', '00000000-0000-4000-b100-000000000053', '2022-07-25', 'active', 'contractual', null, null);

-- Draft daily rates, one set per employee (PAY-2). AEP-2021-003 shows a raise, so
-- past cutoffs keep the old rate. AEP-2022-001 is project-based and AEP-2022-002
-- contractual, both on the minimum wage.
insert into public.employee_rates (employee_id, daily_rate, effective_date) values
  ('00000000-0000-4000-d000-000000000001', 850.00, '2026-01-01'),
  ('00000000-0000-4000-d000-000000000002', 900.00, '2025-07-01'),
  ('00000000-0000-4000-d000-000000000003', 820.00, '2026-01-01'),
  ('00000000-0000-4000-d000-000000000007', 800.00, '2026-01-01'),
  ('00000000-0000-4000-d000-000000000008', 645.00, '2026-01-01'),
  ('00000000-0000-4000-d000-000000000009', 610.00, '2025-01-01'),
  ('00000000-0000-4000-d000-000000000009', 650.00, '2026-01-01'),
  ('00000000-0000-4000-d000-000000000012', 650.00, '2026-01-01'),
  ('00000000-0000-4000-d000-000000000014', 700.00, '2026-01-01'),
  ('00000000-0000-4000-d000-000000000015', 700.00, '2026-01-01'),
  ('00000000-0000-4000-d000-000000000018', 645.00, '2026-01-01');

-- A draft minimum wage, so every rate is checked against it (contribution-split ticket 04).
insert into public.minimum_wages (daily_rate, effective_date) values (645.00, '2026-01-01');

-- Fake inventory items, at least 5 per category (INV-17). The categories come from a migration.
insert into public.inventory_items (category_id, name, size, unit)
select c.id, i.name, i.size, i.unit
from (values
  ('Office Supplies', 'Bond paper', 'A4', 'ream'), ('Office Supplies', 'Bond paper', 'Long', 'ream'),
  ('Office Supplies', 'Ballpen black', null, 'piece'), ('Office Supplies', 'Packing tape', '2 in', 'roll'),
  ('Office Supplies', 'Stapler wire', 'No. 35', 'box'), ('Office Supplies', 'Brown envelope', 'Long', 'piece'),
  ('Modular', 'Tent frame pole', '3 m', 'piece'), ('Modular', 'Tent corner joint', null, 'piece'),
  ('Modular', 'Tent canopy', '3 x 3 m', 'piece'), ('Modular', 'Tent base plate', null, 'piece'),
  ('Modular', 'Tent side wall', '3 m', 'piece'),
  ('Plastic', 'Plastic sheet clear', '0.3 mm', 'foot'), ('Plastic', 'Plastic sheet black', '0.3 mm', 'foot'),
  ('Plastic', 'Garbage bag', 'XL', 'pack'), ('Plastic', 'Cable tie', '8 in', 'pack'), ('Plastic', 'Stretch film', '18 in', 'roll'),
  ('Seaming', 'Cutter blade', '18 mm', 'piece'), ('Seaming', 'Heavy-duty cutter', null, 'piece'),
  ('Seaming', 'Seaming tape', '2 in', 'roll'), ('Seaming', 'Hot-air welder nozzle', null, 'piece'), ('Seaming', 'Seaming thread', null, 'cone'),
  ('Printing', 'Tarpaulin ink cyan', null, 'liter'), ('Printing', 'Tarpaulin ink magenta', null, 'liter'),
  ('Printing', 'Tarpaulin ink yellow', null, 'liter'), ('Printing', 'Tarpaulin ink black', null, 'liter'), ('Printing', 'Sticker paper glossy', null, 'foot'),
  ('Tarp', 'Tarp white', '4 ft', 'foot'), ('Tarp', 'Tarp white', '5 ft', 'foot'), ('Tarp', 'Tarp white', '6 ft', 'foot'),
  ('Tarp', 'Tarp white', '8 ft', 'foot'), ('Tarp', 'Tarp white', '10 ft', 'foot'),
  ('Bolts', 'Bolt', 'M8 x 50 mm', 'piece'), ('Bolts', 'Bolt', 'M10 x 50 mm', 'piece'), ('Bolts', 'Bolt', 'M12 x 50 mm', 'piece'),
  ('Bolts', 'Nut', 'M10', 'piece'), ('Bolts', 'Washer', 'M10', 'piece'),
  ('Acrylic', 'Acrylic clear', '3 mm', 'sheet'), ('Acrylic', 'Acrylic clear', '5 mm', 'sheet'),
  ('Acrylic', 'Acrylic white', '3 mm', 'sheet'), ('Acrylic', 'Acrylic black', '3 mm', 'sheet'), ('Acrylic', 'Acrylic glue', null, 'bottle'),
  ('Box', 'Box', '10 x 10 x 10 in', 'piece'), ('Box', 'Box', '12 x 12 x 12 in', 'piece'),
  ('Box', 'Box', '18 x 12 x 12 in', 'piece'), ('Box', 'Box', '24 x 18 x 18 in', 'piece'), ('Box', 'Box file', 'Long', 'piece')
) as i(category, name, size, unit)
join public.inventory_categories c on c.name = i.category;

-- Fake vehicles for itineraries (ITIN-2), one per vehicle category at least (MAINT-13).
insert into public.maintenance_equipment (id, name, category, model, identifier, fuel_type) values
  (gen_random_uuid(), 'Van 1', 'Passenger car', 'Toyota Hiace', 'NAA 1234', 'Diesel'),
  (gen_random_uuid(), 'Van 2', 'Passenger car', 'Nissan Urvan', 'NAB 5678', 'Diesel'),
  (gen_random_uuid(), 'Sedan', 'Passenger car', 'Toyota Vios', 'NAC 2468', 'Gasoline'),
  (gen_random_uuid(), 'Pickup truck', 'Utility vehicle', 'Isuzu D-Max', 'NAD 1357', 'Diesel'),
  (gen_random_uuid(), 'Motorcycle 1', 'Motorcycle', 'Honda Click 125', '123 ABC', 'Gasoline');
