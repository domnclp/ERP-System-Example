-- Departments and job designations (REC-2, REC-5): the seeded lists, an
-- employee's designation belongs to their department, both are required,
-- names unique per department, the archived-designation and archived-department
-- guards, the Field staff mark, RLS and delete.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(31);

create function pg_temp.act_as(p_email text, p_aal text) returns void
language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', (select id from auth.users where email = p_email),
      'role', 'authenticated',
      'aal', p_aal
    )::text,
    true
  );
  set local role authenticated;
end;
$$;

-- The seeded lists.
select is(
  (select count(*) from public.departments where archived_at is null and name in
    ('Logistics', 'Finance and Accounting', 'Sales', 'Fabrication', 'Operations', 'Inventory', 'Printing', 'Production', 'Construction')),
  9::bigint, 'the 9 company departments are there');
select is(
  (select count(*) from public.job_designations where id::text like '00000000-0000-4000-b100-%' and archived_at is null),
  28::bigint, 'the 28 seeded job designations are there');
select is(
  (select d.name from public.job_designations j join public.departments d on d.id = j.department_id where j.id = '00000000-0000-4000-b100-000000000013'),
  'Logistics', 'Driver belongs to Logistics');
select is(
  (select array_agg(j.name order by j.name) from public.job_designations j join public.departments d on d.id = j.department_id
     where j.field_staff and j.archived_at is null and j.id::text like '00000000-0000-4000-b100-%'),
  array['Driver', 'Liaison Officer'], 'Logistics Driver and Liaison Officer start marked Field staff (REC-2)');
select is((select field_staff from public.job_designations where id = '00000000-0000-4000-b100-000000000011'), false,
  'other designations start unmarked');

-- Setup as trusted code: Juan, a Logistics Driver.
insert into public.employees (id, first_name, last_name, employment_type, department_id, job_designation_id)
  values ('00000000-0000-4000-d000-000000000a01', 'Juan', 'Dela Cruz', 'regular',
    '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000013');

-- Belonging to the department.
select throws_ok(
  $$ insert into public.employees (first_name, last_name, employment_type, department_id, job_designation_id)
     values ('Rosa', 'Reyes', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000042') $$,
  '23503', null, 'a designation from another department is refused');
select throws_ok(
  $$ update public.employees set department_id = '00000000-0000-4000-b000-000000000004' where id = '00000000-0000-4000-d000-000000000a01' $$,
  '23503', null, 'changing the department alone is refused while the designation is from the old one');
select lives_ok(
  $$ update public.employees set department_id = '00000000-0000-4000-b000-000000000004', job_designation_id = '00000000-0000-4000-b100-000000000042'
     where id = '00000000-0000-4000-d000-000000000a01' $$,
  'changing both together works');

-- Required fields.
select throws_ok(
  $$ insert into public.employees (first_name, last_name, employment_type, job_designation_id)
     values ('Rosa', 'Reyes', 'regular', '00000000-0000-4000-b100-000000000013') $$,
  '23502', null, 'an employee needs a department');
select throws_ok(
  $$ insert into public.employees (first_name, last_name, employment_type, department_id)
     values ('Rosa', 'Reyes', 'regular', '00000000-0000-4000-b000-000000000001') $$,
  '23502', null, 'an employee needs a job designation');

-- Unique per department.
select throws_ok(
  $$ insert into public.job_designations (department_id, name) values ('00000000-0000-4000-b000-000000000001', 'driver') $$,
  '23505', null, 'a department can''t have the same designation twice, in any case');
select lives_ok(
  $$ insert into public.job_designations (department_id, name) values ('00000000-0000-4000-b000-000000000004', 'Driver') $$,
  'the same name is allowed in another department');

-- The archived-designation guard: Juan holds Old job, which is then archived.
insert into public.job_designations (id, department_id, name)
  values ('00000000-0000-4000-b100-0000000000f1', '00000000-0000-4000-b000-000000000004', 'Old job');
update public.employees set job_designation_id = '00000000-0000-4000-b100-0000000000f1', status = 'separated', separation_reason = 'resigned', separated_on = current_date where id = '00000000-0000-4000-d000-000000000a01';
select lives_ok(
  $$ update public.job_designations set archived_at = now() where id = '00000000-0000-4000-b100-0000000000f1' $$,
  'a designation only separated employees hold can be archived');
update public.employees set status = 'active', separation_reason = null, separated_on = null where id = '00000000-0000-4000-d000-000000000a01';
select lives_ok(
  $$ update public.employees set first_name = 'Juanito', job_designation_id = '00000000-0000-4000-b100-0000000000f1' where id = '00000000-0000-4000-d000-000000000a01' $$,
  'an employee already holding an archived designation keeps it');
select throws_ok(
  $$ insert into public.employees (first_name, last_name, employment_type, department_id, job_designation_id)
     values ('Rosa', 'Reyes', 'regular', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-0000000000f1') $$,
  '23514', 'That job designation is archived. Pick another from the department''s list.',
  'a new employee can''t get an archived designation');
select throws_ok(
  $$ update public.employees set job_designation_id = '00000000-0000-4000-b100-0000000000f1' where employee_no = 'AEP-2021-002' $$,
  '23514', null, 'an employee can''t be changed to an archived designation');

-- A designation active employees hold can't be archived, even by a direct call.
insert into public.job_designations (id, department_id, name)
  values ('00000000-0000-4000-b100-0000000000f2', '00000000-0000-4000-b000-000000000004', 'Held job');
insert into public.employees (first_name, last_name, employment_type, department_id, job_designation_id)
  values ('Rosa', 'Reyes', 'regular', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-0000000000f2');
select throws_ok(
  $$ update public.job_designations set archived_at = now() where id = '00000000-0000-4000-b100-0000000000f2' $$,
  '23514', 'Move its 1 employee to another job designation first.',
  'a designation an active employee holds can''t be archived');

-- Names are trimmed and at most 80 characters.
select throws_ok(
  $$ insert into public.job_designations (department_id, name) values ('00000000-0000-4000-b000-000000000001', ' driver ') $$,
  '23514', null, 'a name with spaces around it is refused, so it can''t pass the duplicate check');
select throws_ok(
  $$ insert into public.job_designations (department_id, name) values ('00000000-0000-4000-b000-000000000001', repeat('x', 81)) $$,
  '23514', null, 'a name over 80 characters is refused');

-- An archived department takes no new designations or employees.
insert into public.departments (id, name) values ('00000000-0000-4000-b000-0000000000f1', 'Closed department');
insert into public.job_designations (id, department_id, name) values
  ('00000000-0000-4000-b100-0000000000f3', '00000000-0000-4000-b000-0000000000f1', 'Closed job'),
  ('00000000-0000-4000-b100-0000000000f4', '00000000-0000-4000-b000-0000000000f1', 'Open job');
update public.job_designations set archived_at = now() where id = '00000000-0000-4000-b100-0000000000f3';
update public.departments set archived_at = now() where id = '00000000-0000-4000-b000-0000000000f1';
select throws_ok(
  $$ insert into public.job_designations (department_id, name) values ('00000000-0000-4000-b000-0000000000f1', 'New job') $$,
  '23514', null, 'a designation can''t be added to an archived department');
select throws_ok(
  $$ update public.job_designations set archived_at = null where id = '00000000-0000-4000-b100-0000000000f3' $$,
  '23514', null, 'a designation can''t be restored in an archived department');
select throws_ok(
  $$ update public.employees set department_id = '00000000-0000-4000-b000-0000000000f1', job_designation_id = '00000000-0000-4000-b100-0000000000f4'
     where id = '00000000-0000-4000-d000-000000000a01' $$,
  '23514', 'That department is archived. Pick another department.',
  'an employee can''t be moved into an archived department');

-- RLS: the Admin test account on a role with Employees View only.
update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000a1', 'Designations test');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000a1' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.job_designations), 0::bigint, 'with no permissions, no designations show');

reset role;
select set_config('request.jwt.claims', '', true);
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-0000000000a1', 'employees', 'view');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select ok((select count(*) from public.job_designations) > 0, 'Employees View sees the designations');
select throws_ok(
  $$ insert into public.job_designations (department_id, name) values ('00000000-0000-4000-b000-000000000001', 'Dispatcher') $$,
  '42501', null, 'Employees View alone can''t add a designation');
update public.job_designations set name = 'Drivers' where id = '00000000-0000-4000-b100-000000000013';
select is((select name from public.job_designations where id = '00000000-0000-4000-b100-000000000013'), 'Driver',
  'Employees View alone can''t rename a designation');
update public.job_designations set field_staff = false where id = '00000000-0000-4000-b100-000000000013';
select is((select field_staff from public.job_designations where id = '00000000-0000-4000-b100-000000000013'), true,
  'Employees View alone can''t change the Field staff mark');

reset role;
select set_config('request.jwt.claims', '', true);
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-0000000000a1', 'employees', 'create'),
  ('00000000-0000-4000-a000-0000000000a1', 'employees', 'edit');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.job_designations (department_id, name) values ('00000000-0000-4000-b000-000000000001', 'Dispatcher') $$,
  'Employees Create adds a designation');
select lives_ok(
  $$ update public.job_designations set name = 'Dispatch Officer' where department_id = '00000000-0000-4000-b000-000000000001' and name = 'Dispatcher' $$,
  'Employees Edit renames a designation');
update public.job_designations set field_staff = false where id = '00000000-0000-4000-b100-000000000013';
select is((select field_staff from public.job_designations where id = '00000000-0000-4000-b100-000000000013'), false,
  'Employees Edit removes the Field staff mark');

-- Delete is refused, even for the Super Admin.
reset role;
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select throws_ok(
  $$ delete from public.job_designations where id = '00000000-0000-4000-b100-000000000092' $$,
  '42501', null, 'nobody can delete a job designation');

select * from finish();
rollback;
