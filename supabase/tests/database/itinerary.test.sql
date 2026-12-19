-- The Itinerary module (ITIN-1 to ITIN-8, ACC-5, ACC-7): grants, RLS, guards and the save function.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(92);

create function pg_temp.act_as(p_email text) returns void
language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', (select id from auth.users where email = p_email), 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
  set local role authenticated;
end;
$$;

-- The module and the starter grants.
select results_eq(
  $$ select r.name, array_agg(p.action::text order by p.action) from public.roles r
     join public.role_permissions p on p.role_id = r.id and p.module = 'itinerary'
     where r.id::text like '00000000-0000-4000-a000-%' and not r.is_super_admin
     group by r.name order by r.name $$,
  $$ values ('Logistics Assistant', array['view', 'create', 'edit', 'delete', 'export']),
            ('Logistics Head', array['view', 'create', 'edit', 'delete', 'export']) $$,
  'only the Logistics Head and Logistics Assistant start with Itinerary, and with the full module');
select throws_ok(
  $$ insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000003', 'itinerary', 'approve') $$,
  '23514', null, 'Itinerary has no Approve');

-- Fixtures, written as trusted code: a van, a printer, and three test roles.
update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
insert into public.maintenance_equipment (id, name, category, fuel_type) values
  ('00000000-0000-4000-e000-000000000701', 'Test van', 'Utility vehicle', 'Diesel');
insert into public.maintenance_equipment (id, name, category) values
  ('00000000-0000-4000-e000-000000000702', 'Test printer', 'Printer');
insert into public.roles (id, name) values
  ('00000000-0000-4000-e000-000000000711', 'Itinerary test planner'),
  ('00000000-0000-4000-e000-000000000712', 'Itinerary test viewer'),
  ('00000000-0000-4000-e000-000000000713', 'Itinerary test editor'),
  ('00000000-0000-4000-e000-000000000714', 'Itinerary test archiver');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-e000-000000000711', 'itinerary', 'view'),
  ('00000000-0000-4000-e000-000000000711', 'itinerary', 'create'),
  ('00000000-0000-4000-e000-000000000712', 'itinerary', 'view'),
  ('00000000-0000-4000-e000-000000000713', 'itinerary', 'view'),
  ('00000000-0000-4000-e000-000000000713', 'itinerary', 'edit'),
  ('00000000-0000-4000-e000-000000000714', 'itinerary', 'view'),
  ('00000000-0000-4000-e000-000000000714', 'itinerary', 'delete');
create temp table t_stops as select
  '[{"time": "09:00", "purpose": "Drop Team Andy, National Museum Manila", "contact_person": "Andy", "contact_number": "09171234567", "instructions": "Bring cash"},
    {"purpose": "Pick up brochures", "contact_person": "Dera", "contact_number": "09181112222"}]'::jsonb as two,
  (select jsonb_agg(jsonb_build_object('purpose', 'Errand ' || n, 'contact_person', 'Someone', 'contact_number', '09171234567'))
   from generate_series(1, 11) n) as eleven;
grant select on t_stops to authenticated;

-- A planner: Itinerary View and Create.
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000711' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select lives_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e000-000000000721', (now() at time zone 'Asia/Manila')::date + 1,
       '00000000-0000-4000-e000-000000000701', '08:00',
       array['00000000-0000-4000-d000-000000000001', '00000000-0000-4000-d000-000000000002']::uuid[], (select two from t_stops)) $$,
  'Itinerary Create saves an itinerary with its people and stops');
select lives_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e000-000000000722', (now() at time zone 'Asia/Manila')::date,
       null, null, array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops)) $$,
  'today is allowed, and the vehicle and departure time are optional');
select is((select prepared_by from public.itineraries where id = '00000000-0000-4000-e000-000000000721'), auth.uid(),
  'the itinerary records the admin who prepared it');
select is((select count(*) from public.itinerary_people where itinerary_id = '00000000-0000-4000-e000-000000000721'), 2::bigint,
  'both people are saved');
select results_eq(
  $$ select position::integer, stop_time::text, contact_number, instructions from public.itinerary_stops
     where itinerary_id = '00000000-0000-4000-e000-000000000721' order by position $$,
  $$ values (1, '09:00:00', '09171234567', 'Bring cash'), (2, null, '09181112222', null) $$,
  'the stops are saved in order, the time and Instructions optional');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date - 1, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops)) $$,
  '23514', 'Pick today or a later date.', 'a date before today is refused');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select eleven from t_stops)) $$,
  '23514', 'An itinerary holds at most 10 stops. Make a second itinerary.', 'an 11th stop is refused');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[],
       '[{"purpose": "Errand", "contact_person": "Someone", "contact_number": "0817123456"}]') $$,
  '23514', 'Enter a mobile number like 0917 123 4567.', 'a number that isn''t 09 and 9 digits is refused');
select lives_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e001-000000000729', (now() at time zone 'Asia/Manila')::date + 1, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[],
       '[{"purpose": "Errand", "contact_person": null, "contact_number": null}, {"purpose": "Errand", "contact_person": " ", "contact_number": ""},
         {"purpose": "Errand", "contact_person": "Dera"}]') $$,
  'a stop''s contact person and contact number are optional');
select results_eq(
  $$ select contact_person, contact_number from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e001-000000000729' order by position $$,
  $$ values (null::text, null::text), (null, null), ('Dera', null) $$,
  'a blank contact person or contact number is saved as none');
-- The address the admin types (ITIN-3). The saves above send none, like an app from before the column.
select is((select count(address) from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e000-000000000721'), 0::bigint,
  'a save without addresses works and leaves them empty');
select lives_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e001-000000000728', (now() at time zone 'Asia/Manila')::date + 1, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[],
       jsonb_build_array(jsonb_build_object('purpose', 'Errand', 'address', ' 12 Rizal Ave, Sample City '), jsonb_build_object('purpose', 'Errand', 'address', ' '),
         jsonb_build_object('purpose', 'Errand', 'address', null), jsonb_build_object('purpose', 'Errand', 'address', repeat('a', 200)))) $$,
  'a stop''s address is optional, up to 200 characters');
select results_eq(
  $$ select address from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e001-000000000728' order by position $$,
  $$ values ('12 Rizal Ave, Sample City'), (null::text), (null), (repeat('a', 200)) $$,
  'an address is saved trimmed, and a blank one as none');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date + 1, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[],
       jsonb_build_array(jsonb_build_object('purpose', 'Errand', 'address', repeat('a', 201)))) $$,
  '23514', null, 'an address over 200 characters is refused');
select throws_ok(
  $$ update public.itinerary_stops set address = 'Changed' $$, '42501', null, 'an address is changed only through the save function');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date, '00000000-0000-4000-e000-000000000702', null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops)) $$,
  '23514', 'Pick a vehicle from Maintenance.', 'equipment that isn''t a vehicle is refused');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date, null, null,
       array['00000000-0000-4000-d000-000000000012']::uuid[], (select two from t_stops)) $$,
  '23514', 'A separated employee can''t go on an itinerary. Pick another employee.', 'a separated employee is refused');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date, null, null, array[]::uuid[], (select two from t_stops)) $$,
  '23514', 'Pick at least one employee.', 'an itinerary needs an employee');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], '[]') $$,
  '23514', 'Add at least one stop.', 'an itinerary needs a stop');
select throws_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e000-000000000721', (now() at time zone 'Asia/Manila')::date + 1, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops)) $$,
  '42501', null, 'changing a saved itinerary needs Itinerary Edit');
select results_eq(
  $$ select vehicle, people, stops from public.itinerary_list() where id = '00000000-0000-4000-e000-000000000721' $$,
  $$ values ('Test van', array['Jose Bautista', 'Maria Santos'], 2) $$,
  'the list names the people and the vehicle and counts the stops');
select results_eq(
  $$ select vehicle_id, employee_ids from public.itinerary_list() where id = '00000000-0000-4000-e000-000000000721' $$,
  $$ values ('00000000-0000-4000-e000-000000000701'::uuid,
             array['00000000-0000-4000-d000-000000000002', '00000000-0000-4000-d000-000000000001']::uuid[]) $$,
  'the list gives the vehicle and the people''s ids in the order of their names');
select ok(
  exists (select from public.itinerary_choices() where kind = 'vehicle' and id = '00000000-0000-4000-e000-000000000701')
  and not exists (select from public.itinerary_choices() where id in ('00000000-0000-4000-e000-000000000702', '00000000-0000-4000-d000-000000000012'))
  and exists (select from public.itinerary_choices() where kind = 'employee' and id = '00000000-0000-4000-d000-000000000001'),
  'the choices list active employees and vehicles only, without Employees or Maintenance View');
select throws_ok(
  $$ insert into public.itineraries (id, itinerary_date, prepared_by) values (gen_random_uuid(), '2099-01-01', auth.uid()) $$,
  '42501', null, 'itineraries are written only through the save function');
select throws_ok(
  $$ update public.itinerary_stops set purpose = 'Changed' $$, '42501', null, 'stops are changed only through the save function');
select throws_ok(
  $$ delete from public.itinerary_stops $$, '42501', null, 'deleting a stop is refused');
select throws_ok(
  $$ delete from public.itineraries $$, '42501', null, 'deleting an itinerary is refused');
reset role;
select set_config('request.jwt.claims', '', true);

-- A viewer: Itinerary View only.
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000712' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select is((select count(*) from public.itineraries where id::text like '00000000-0000-4000-e000-%'), 2::bigint,
  'Itinerary View reads itineraries');
select is((select count(*) from public.itinerary_list() where id::text like '00000000-0000-4000-e000-%'), 2::bigint,
  'Itinerary View reads the list with names');
select is((select count(*) from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e000-000000000721'), 2::bigint,
  'Itinerary View reads stops');
select results_eq(
  $$ select vehicle_id, people_ids, people, archived_at is null from public.itinerary_busy() where id = '00000000-0000-4000-e000-000000000721' $$,
  $$ values ('00000000-0000-4000-e000-000000000701'::uuid,
             array['00000000-0000-4000-d000-000000000002', '00000000-0000-4000-d000-000000000001']::uuid[],
             array['Jose Bautista', 'Maria Santos'], true) $$,
  'Itinerary View reads who and what is on each itinerary, for the warnings');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops)) $$,
  '42501', null, 'creating an itinerary needs Itinerary Create');
select is((select count(*) from public.itinerary_choices()), 0::bigint, 'the choices need Itinerary Create or Edit');
select throws_ok(
  $$ select public.itinerary_set_archived('00000000-0000-4000-e000-000000000721', true) $$,
  '42501', null, 'Itinerary View alone can''t archive');
reset role;
select set_config('request.jwt.claims', '', true);

-- An editor: Itinerary View and Edit. Saving replaces the people and stops, in the new order.
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000713' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select lives_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e000-000000000721', (now() at time zone 'Asia/Manila')::date + 1, null, '07:30',
       array['00000000-0000-4000-d000-000000000002']::uuid[],
       '[{"purpose": "Pick up brochures", "contact_person": "Dera", "contact_number": "09181112222"},
         {"purpose": "Submit flyers", "contact_person": "Lea", "contact_number": "09190000000"},
         {"purpose": "Buy load", "contact_person": "Ben", "contact_number": "09201234567"}]') $$,
  'Itinerary Edit saves changes to an itinerary');
select results_eq(
  $$ select position::integer, purpose from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e000-000000000721' order by position $$,
  $$ values (1, 'Pick up brochures'), (2, 'Submit flyers'), (3, 'Buy load') $$,
  'the save function adds, reorders and removes stops');
select results_eq(
  $$ select vehicle, people, departure_time from public.itinerary_list() where id = '00000000-0000-4000-e000-000000000721' $$,
  $$ values (null::text, array['Jose Bautista'], '07:30'::time) $$,
  'the people, vehicle and departure time are replaced');
select isnt((select prepared_by from public.itineraries where id = '00000000-0000-4000-e000-000000000721'), null,
  'the preparer stays');
reset role;
select set_config('request.jwt.claims', '', true);

-- The date lock (ITIN-6). Fixtures as trusted code: an itinerary from yesterday with a person and a stop,
-- and a future one that is archived. The guards are switched off only to write the past one.
alter table public.itineraries disable trigger itinerary_guard;
alter table public.itinerary_people disable trigger itinerary_people_lock;
alter table public.itinerary_stops disable trigger itinerary_stops_lock;
insert into public.itineraries (id, itinerary_date, prepared_by)
  select '00000000-0000-4000-e000-000000000731', (now() at time zone 'Asia/Manila')::date - 1, user_id from public.admin_accounts limit 1;
insert into public.itinerary_people (itinerary_id, employee_id)
  values ('00000000-0000-4000-e000-000000000731', '00000000-0000-4000-d000-000000000001');
insert into public.itinerary_stops (itinerary_id, position, purpose, contact_person, contact_number)
  values ('00000000-0000-4000-e000-000000000731', 1, 'Past errand', 'Someone', '09171234567');
alter table public.itineraries enable trigger itinerary_guard;
alter table public.itinerary_people enable trigger itinerary_people_lock;
alter table public.itinerary_stops enable trigger itinerary_stops_lock;
insert into public.itineraries (id, itinerary_date, prepared_by, archived_at)
  select '00000000-0000-4000-e000-000000000732', (now() at time zone 'Asia/Manila')::date + 2, user_id, now() from public.admin_accounts limit 1;
insert into public.itinerary_people (itinerary_id, employee_id)
  values ('00000000-0000-4000-e000-000000000732', '00000000-0000-4000-d000-000000000001');
insert into public.itinerary_stops (itinerary_id, position, purpose, contact_person, contact_number)
  values ('00000000-0000-4000-e000-000000000732', 1, 'Archived errand', 'Someone', '09171234567');

select throws_ok(
  $$ update public.itineraries set departure_time = '10:00' where id = '00000000-0000-4000-e000-000000000731' $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a past itinerary can''t be changed, even by trusted code');
select throws_ok(
  $$ update public.itineraries set itinerary_date = (now() at time zone 'Asia/Manila')::date + 1 where id = '00000000-0000-4000-e000-000000000731' $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a past itinerary can''t be moved to a new date');
select throws_ok(
  $$ update public.itinerary_stops set purpose = 'Changed' where itinerary_id = '00000000-0000-4000-e000-000000000731' $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a past itinerary''s stop can''t be changed');
select throws_ok(
  $$ update public.itinerary_stops set address = 'Changed' where itinerary_id = '00000000-0000-4000-e000-000000000731' $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a past itinerary''s stop address can''t be changed');
select throws_ok(
  $$ insert into public.itinerary_stops (itinerary_id, position, purpose, contact_person, contact_number)
     values ('00000000-0000-4000-e000-000000000731', 2, 'Late errand', 'Someone', '09171234567') $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a stop can''t be added to a past itinerary');
select throws_ok(
  $$ delete from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e000-000000000731' $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a stop can''t be removed from a past itinerary');
select throws_ok(
  $$ insert into public.itinerary_people (itinerary_id, employee_id)
     values ('00000000-0000-4000-e000-000000000731', '00000000-0000-4000-d000-000000000002') $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a person can''t be added to a past itinerary');
select throws_ok(
  $$ delete from public.itinerary_people where itinerary_id = '00000000-0000-4000-e000-000000000731' $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a person can''t be removed from a past itinerary');
select lives_ok(
  $$ update public.itineraries set archived_at = now() where id = '00000000-0000-4000-e000-000000000731' $$,
  'a past itinerary can still be archived');
select lives_ok(
  $$ update public.itineraries set archived_at = null where id = '00000000-0000-4000-e000-000000000731' $$,
  'and restored');

-- An editor can't save a past or an archived itinerary.
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000713' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select throws_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e000-000000000731', (now() at time zone 'Asia/Manila')::date, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops)) $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'the save function refuses an itinerary whose date has passed');
select throws_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e000-000000000732', (now() at time zone 'Asia/Manila')::date + 2, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops)) $$,
  '23514', 'This itinerary is archived. Restore it to change it.', 'the save function refuses an archived itinerary');
select is((select count(*) from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e000-000000000731'), 1::bigint,
  'a refused save leaves the stops as they were');
select throws_ok(
  $$ select public.itinerary_set_archived('00000000-0000-4000-e000-000000000721', true) $$,
  '42501', null, 'archiving needs Itinerary Archive');
reset role;
select set_config('request.jwt.claims', '', true);

-- An archiver: Itinerary View and Archive. Archive and restore work on a past itinerary, and say what's wrong otherwise.
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000714' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select lives_ok(
  $$ select public.itinerary_set_archived('00000000-0000-4000-e000-000000000731', true) $$,
  'Itinerary Archive archives an itinerary whose date has passed');
select isnt((select archived_at from public.itineraries where id = '00000000-0000-4000-e000-000000000731'), null,
  'the archive date is set');
select throws_ok(
  $$ select public.itinerary_set_archived('00000000-0000-4000-e000-000000000731', true) $$,
  '23514', 'This itinerary is already archived or gone. Refresh the page.', 'archiving twice is refused');
select lives_ok(
  $$ select public.itinerary_set_archived('00000000-0000-4000-e000-000000000731', false) $$,
  'Itinerary Archive restores it');
select is((select archived_at from public.itineraries where id = '00000000-0000-4000-e000-000000000731'), null,
  'the archive date is cleared');
select throws_ok(
  $$ select public.itinerary_set_archived('00000000-0000-4000-e000-000000000731', false) $$,
  '23514', 'This itinerary isn''t archived or is gone. Refresh the page.', 'restoring one that isn''t archived is refused');
select throws_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e000-000000000721', (now() at time zone 'Asia/Manila')::date + 1, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops)) $$,
  '42501', null, 'Itinerary Archive alone doesn''t edit');
reset role;
select set_config('request.jwt.claims', '', true);

-- No Itinerary access: the Admin role.
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000002' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select is((select count(*) from public.itineraries), 0::bigint, 'without Itinerary View no itinerary is visible');
select is((select count(*) from public.itinerary_list()), 0::bigint, 'without Itinerary View the list is empty');
select is((select count(address) from public.itinerary_stops), 0::bigint, 'without Itinerary View no stop address is visible');
reset role;
select set_config('request.jwt.claims', '', true);

-- The guards hold for trusted code too.
select throws_ok(
  $$ insert into public.itinerary_stops (itinerary_id, position, purpose, contact_person, contact_number)
     values ('00000000-0000-4000-e000-000000000721', 11, 'Errand', 'Someone', '09171234567') $$,
  '23514', null, 'a stop past position 10 is refused');
select throws_ok(
  $$ insert into public.itinerary_stops (itinerary_id, position, purpose, contact_person, contact_number)
     values ('00000000-0000-4000-e000-000000000721', 4, 'Errand', 'Someone', '0917 123 4567') $$,
  '23514', null, 'a contact number with anything but 09 and 9 digits is refused');
select throws_ok(
  $$ insert into public.itineraries (id, itinerary_date, prepared_by)
     select gen_random_uuid(), (now() at time zone 'Asia/Manila')::date - 1, user_id from public.admin_accounts limit 1 $$,
  '23514', 'Pick today or a later date.', 'a past date is refused for trusted code');
select throws_ok(
  $$ insert into public.itinerary_people (itinerary_id, employee_id)
     values ('00000000-0000-4000-e000-000000000721', '00000000-0000-4000-d000-000000000033') $$,
  '23514', 'A separated employee can''t go on an itinerary. Pick another employee.', 'a separated employee is refused for trusted code');

-- Places (ITIN-8): place IDs only, on the itinerary and its stops, locked with the date.
select has_column('public', 'itineraries', 'start_place_id', 'an itinerary has an optional start place ID');
select has_column('public', 'itineraries', 'end_place_id', 'an itinerary has an optional end place ID');
select col_default_is('public', 'itineraries', 'finish_at_last_stop', 'false', '"Finish at the last stop" is off by default');
select has_column('public', 'itinerary_stops', 'place_id', 'a stop has an optional place ID');
update public.employer set office_place_id = 'ChIJOfficeTest123';
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000711' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select is(public.itinerary_office_place(), 'ChIJOfficeTest123', 'Itinerary View reads the Office place without Payroll View');
select lives_ok(
  $$ select public.itinerary_save('00000000-0000-4000-e000-000000000741', (now() at time zone 'Asia/Manila')::date + 1, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[],
       '[{"purpose": "Errand", "contact_person": "Someone", "contact_number": "09171234567", "place_id": "ChIJStop-1_a"},
         {"purpose": "Buy load", "contact_person": "Someone", "contact_number": "09171234567", "place_id": ""}]',
       'ChIJOfficeTest123', null, true) $$,
  'the save keeps the start, "Finish at the last stop" and each stop''s place');
select results_eq(
  $$ select start_place_id, end_place_id, finish_at_last_stop from public.itineraries where id = '00000000-0000-4000-e000-000000000741' $$,
  $$ values ('ChIJOfficeTest123', null::text, true) $$,
  'the start and the end are saved');
select results_eq(
  $$ select place_id from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e000-000000000741' order by position $$,
  $$ values ('ChIJStop-1_a'), (null::text) $$,
  'a stop''s place is optional');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops), 'National Museum, Manila', null, false) $$,
  '23514', null, 'a name or address can''t be saved as a place ID');
select throws_ok(
  $$ select public.itinerary_save(gen_random_uuid(), (now() at time zone 'Asia/Manila')::date, null, null,
       array['00000000-0000-4000-d000-000000000001']::uuid[], (select two from t_stops), null, 'ChIJEnd', true) $$,
  '23514', null, 'an end place and "Finish at the last stop" can''t both be set');
reset role;
select set_config('request.jwt.claims', '', true);
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000002' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select is(public.itinerary_office_place(), null, 'without Itinerary View the Office place isn''t given');
reset role;
select set_config('request.jwt.claims', '', true);
select throws_ok(
  $$ update public.itineraries set start_place_id = 'ChIJLate' where id = '00000000-0000-4000-e000-000000000731' $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a past itinerary''s start can''t be changed');
select throws_ok(
  $$ update public.itinerary_stops set place_id = 'ChIJLate' where itinerary_id = '00000000-0000-4000-e000-000000000731' $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'a past itinerary''s stop place can''t be changed');

-- ITIN-10. The PDF's business name and TIN, for Itinerary View and Export without Payroll View or Admins View.
insert into public.roles (id, name) values
  ('00000000-0000-4000-e000-000000000715', 'Itinerary test downloader'),
  ('00000000-0000-4000-e000-000000000716', 'Itinerary test export only');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-e000-000000000715', 'attendance', 'view'),
  ('00000000-0000-4000-e000-000000000715', 'itinerary', 'view'),
  ('00000000-0000-4000-e000-000000000715', 'itinerary', 'export'),
  ('00000000-0000-4000-e000-000000000716', 'itinerary', 'export');
update public.employer set business_name = 'Test Trading', registered_name = 'Maria Santos Cruz', tin = '123-456-789-000';
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000715' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select results_eq(
  $$ select company, tin from public.itinerary_employer() $$,
  $$ values ('Test Trading', '123-456-789-000') $$,
  'Itinerary View and Export read the business name and TIN');
select is((select count(*) from public.employer), 0::bigint, 'the Employer itself still needs Payroll View or Admins View');
reset role;
select set_config('request.jwt.claims', '', true);
update public.employer set business_name = ' ';
select pg_temp.act_as('admin-test@example.test');
select is((select company from public.itinerary_employer()), 'Maria Santos Cruz', 'the registered name stands in for a blank business name');
reset role;
select set_config('request.jwt.claims', '', true);
update public.employer set registered_name = null;
select pg_temp.act_as('admin-test@example.test');
select results_eq(
  $$ select company, tin from public.itinerary_employer() $$,
  $$ values (null::text, '123-456-789-000') $$,
  'with neither name set, the row still comes with the TIN');
reset role;
select set_config('request.jwt.claims', '', true);
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000712' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select is_empty($$ select * from public.itinerary_employer() $$, 'without Itinerary Export the business name and TIN aren''t given');
reset role;
select set_config('request.jwt.claims', '', true);
update public.admin_accounts set role_id = '00000000-0000-4000-e000-000000000716' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select is_empty($$ select * from public.itinerary_employer() $$, 'nor with Itinerary Export but no Itinerary View');

-- ITIN-12. The nightly clean-up archives itineraries more than 7 days past and deletes those archived
-- more than 30 days ago, with their people and stops. Fixtures as trusted code, guards off to write the past.
reset role;
select set_config('request.jwt.claims', '', true);
alter table public.itineraries disable trigger itinerary_guard;
alter table public.itinerary_people disable trigger itinerary_people_lock;
alter table public.itinerary_stops disable trigger itinerary_stops_lock;
insert into public.itineraries (id, itinerary_date, prepared_by, archived_at)
  select v.id::uuid, (now() at time zone 'Asia/Manila')::date - v.days, a.user_id, now() - v.archived
  from (values ('00000000-0000-4000-e000-0000000007f1', 8, null::interval),
               ('00000000-0000-4000-e000-0000000007f2', 7, null),
               ('00000000-0000-4000-e000-0000000007f3', 40, interval '31 days'),
               ('00000000-0000-4000-e000-0000000007f4', 40, interval '29 days')) v(id, days, archived)
  cross join (select user_id from public.admin_accounts limit 1) a;
insert into public.itinerary_people (itinerary_id, employee_id)
  values ('00000000-0000-4000-e000-0000000007f3', '00000000-0000-4000-d000-000000000001');
insert into public.itinerary_stops (itinerary_id, position, purpose, contact_person, contact_number)
  values ('00000000-0000-4000-e000-0000000007f3', 1, 'Old errand', 'Someone', '09171234567');
alter table public.itineraries enable trigger itinerary_guard;
alter table public.itinerary_people enable trigger itinerary_people_lock;
alter table public.itinerary_stops enable trigger itinerary_stops_lock;

select pg_temp.act_as('admin-test@example.test');
select throws_ok($$ select public.itinerary_expire() $$, '42501', null, 'an admin can''t run the clean-up');
reset role;
select set_config('request.jwt.claims', '', true);
select public.itinerary_expire();
select results_eq(
  $$ select id::text, archived_at is not null from public.itineraries
     where id::text in ('00000000-0000-4000-e000-0000000007f1', '00000000-0000-4000-e000-0000000007f2',
                        '00000000-0000-4000-e000-0000000007f4') order by id $$,
  $$ values ('00000000-0000-4000-e000-0000000007f1', true), ('00000000-0000-4000-e000-0000000007f2', false),
            ('00000000-0000-4000-e000-0000000007f4', true) $$,
  'more than 7 days past is archived; 7 days past and archived 29 days ago stay');
select is((select count(*)::int from public.itineraries where id = '00000000-0000-4000-e000-0000000007f3'), 0,
  'archived more than 30 days ago is deleted');
select is((select count(*)::int from public.itinerary_people where itinerary_id = '00000000-0000-4000-e000-0000000007f3')
  + (select count(*)::int from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e000-0000000007f3'), 0,
  'with its people and stops');
select throws_ok(
  $$ delete from public.itinerary_stops where itinerary_id = '00000000-0000-4000-e000-000000000731' $$,
  '23514', 'This itinerary''s date has passed. It can''t be changed.', 'the date lock is back after the clean-up');

select * from finish();
rollback;
