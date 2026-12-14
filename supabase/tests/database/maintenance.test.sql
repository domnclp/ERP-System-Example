begin;
select plan(51);

create function pg_temp.act_as(p_super boolean, p_aal text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select a.user_id from public.admin_accounts a join public.roles r on a.role_id = r.id
      where (case when p_super then r.is_super_admin else a.email = 'admin-test@example.test' end) and a.archived_at is null limit 1),
    'role', 'authenticated', 'aal', p_aal)::text, true);
  set local role authenticated;
end;
$$;

select pg_temp.act_as(true, 'aal2');
select lives_ok($$
  select public.maintenance_save_equipment('00000000-0000-4000-b1a0-000000000001', true, 'Test printer', 'Printer', null, null, null, '2026-12-01', null, false, null, null, null);
  select public.maintenance_save_equipment('00000000-0000-4000-b1a0-000000000002', true, 'Test truck', 'Utility vehicle', null, null, null, null, null, false, 'Diesel', 1000, null);
$$, 'an authorized admin adds equipment');
select lives_ok($$
  select public.maintenance_report('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000011', 'Paper jam');
  select public.maintenance_report('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000012', 'Loose tray');
  select public.maintenance_report('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000013', 'Faded output');
  select public.maintenance_report('00000000-0000-4000-b1a0-000000000002', '00000000-0000-4000-b1a0-000000000014', 'Tail light');
$$, 'problems can be tracked individually');
select throws_ok($$
  select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000021',
    true, 'Repair', '2026-11-14', 'Cleared jam', null, null, null, false,
    array['00000000-0000-4000-b1a0-000000000011', '00000000-0000-4000-b1a0-000000000014']::uuid[], null, null, null, null, null);
$$, '23514', null, 'a repair cannot close a report for another unit');
select is((select count(*) from public.maintenance_service where id = '00000000-0000-4000-b1a0-000000000021'), 0::bigint, 'the invalid repair did not save');
select is((select service_id from public.maintenance_problems where id = '00000000-0000-4000-b1a0-000000000011'), null::uuid, 'the other report remains open after rollback');
select lives_ok($$
  select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000021',
    true, 'Repair', '2026-11-14', 'Cleared jam and tightened tray', 'Test shop', 125.50, null, true,
    array['00000000-0000-4000-b1a0-000000000011', '00000000-0000-4000-b1a0-000000000012']::uuid[], null, null, null, null, null);
$$, 'one repair closes two selected problems');
select is((select count(*) from public.maintenance_problems where service_id = '00000000-0000-4000-b1a0-000000000021'), 2::bigint, 'both problems point to the repair');
select ok((select needs_repair from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000001'), 'the third report still needs repair');
select is((select next_due from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000001'), '2026-12-01'::date, 'repair leaves the due date alone');
select throws_ok($$
  select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000023',
    true, 'Repair', '2026-11-14', 'Duplicate repair', null, null, null, false,
    array['00000000-0000-4000-b1a0-000000000011']::uuid[], null, null, null, null, null);
$$, '23514', null, 'a repair cannot close an already closed report');
select lives_ok($$
  select public.maintenance_close_report('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000013', 'Duplicate report');
  select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000022',
    true, 'Scheduled maintenance', '2026-11-13', 'Cleaned printer', null, null, '2027-01-15', true, '{}', null, null, null, null, null);
$$, 'an admin can close a report without repair and log scheduled maintenance');
select is((select last_repair from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000001'), '2026-11-14'::date, 'only completed repairs count toward last repair');
select is((select next_due from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000001'), '2027-01-15'::date, 'scheduled maintenance updates the due date');
select lives_ok($$
  insert into storage.objects (bucket_id, name, metadata) values
    ('maintenance', 'receipts/' || auth.uid() || '/00000000-0000-4000-b1a0-000000000031.pdf', '{"mimetype":"application/pdf"}');
  select public.maintenance_save_receipts('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000021',
    null, null, jsonb_build_array(jsonb_build_object('id','00000000-0000-4000-b1a0-000000000031','name','Receipt.pdf',
      'path','receipts/' || auth.uid() || '/00000000-0000-4000-b1a0-000000000031.pdf')));
$$, 'an admin can attach a private receipt');
select throws_ok($$
  select public.maintenance_save_receipts('00000000-0000-4000-b1a0-000000000001', '00000000-0000-4000-b1a0-000000000021',
    '00000000-0000-4000-b1a0-000000000031', 'receipts/' || auth.uid() || '/00000000-0000-4000-b1a0-000000000031.pdf',
    '[{"id":"00000000-0000-4000-b1a0-000000000032","name":"Replacement.pdf","path":"missing"}]');
$$, '23514', null, 'a missing replacement leaves the original receipt in place');
select lives_ok($$select public.maintenance_set_state('00000000-0000-4000-b1a0-000000000001', 'archive')$$, 'an authorized admin can archive equipment');
select is((select r.name from public.maintenance_receipts r join storage.objects o on o.name = r.file_path
  where r.id = '00000000-0000-4000-b1a0-000000000031' and o.bucket_id = 'maintenance'), 'Receipt.pdf', 'archived equipment keeps readable receipts');
select throws_ok($$select public.maintenance_set_state('00000000-0000-4000-b1a0-000000000001', 'out')$$, '23514', null, 'archived equipment cannot be edited');
select lives_ok($$select public.maintenance_set_state('00000000-0000-4000-b1a0-000000000001', 'restore')$$, 'an authorized admin can restore equipment');
-- MAINT-13 to MAINT-17.
select lives_ok($q$select public.maintenance_save_equipment('00000000-0000-4000-b1a0-000000000003', true, 'Test car', 'Passenger car', null, null, null, null, null, false, null, null, null)$q$, 'a moved passenger car can start without a fuel type');
select throws_ok($q$select public.maintenance_save_equipment('00000000-0000-4000-b1a0-000000000004', true, 'Bad printer', 'Printer', null, null, null, null, null, false, 'Gasoline', null, null)$q$, '23514', null, 'a printer has no fuel type');
select throws_ok($q$select 'Vehicle'::public.equipment_category$q$, '22P02', null, 'Vehicle is no longer a category');
select throws_ok($q$select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000002', '00000000-0000-4000-b1a0-000000000041',
  true, 'Scheduled maintenance', '2026-11-14', 'Oil change', null, null, null, false, '{}', null, null, null, null, null)$q$, '23514', null, 'scheduled maintenance on a vehicle needs a reading');
select lives_ok($q$select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000002', '00000000-0000-4000-b1a0-000000000042',
  true, 'Repair', '2026-11-14', 'Fixed mirror', null, null, null, false, '{}', null, null, null, null, null)$q$, 'a repair needs no reading');
select lives_ok($q$select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000002', '00000000-0000-4000-b1a0-000000000043',
  true, 'Repair', '2026-11-14', 'Fixed wiper', null, null, null, false, '{}', 5200, null, null, null, null)$q$, 'a repair can record a reading');
select is((select latest_km from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000002'), 5200, 'the latest reading is the highest');
select throws_ok($q$select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000002', '00000000-0000-4000-b1a0-000000000044',
  true, 'Scheduled maintenance', '2026-11-14', 'PMS', null, null, null, false, '{}', 5300, null, 5000, 'Diesel',
  '[{"position":1,"task":"Engine oil","action":"Replace","mark":"Done"}]')$q$, '23514', null, 'only a passenger car takes a PMS checklist');
select throws_ok($q$select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000003', '00000000-0000-4000-b1a0-000000000045',
  true, 'Scheduled maintenance', '2026-11-14', 'PMS', null, null, null, false, '{}', 5100, null, null, null, null)$q$, '23514', null, 'a passenger car PMS needs its mileage and checklist');
select lives_ok($q$select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000003', '00000000-0000-4000-b1a0-000000000046',
  true, 'Scheduled maintenance', '2026-11-14', '5,000 km service', null, null, '2027-05-14', true, '{}', 5100, 10100, 5000, 'Gasoline',
  '[{"position":1,"task":"Engine oil","action":"Replace","mark":"Done"},{"position":2,"task":"Coolant","action":"Check","mark":"Found a problem","problem":"Low coolant"}]')$q$,
  'an admin logs a passenger car PMS');
select is((select fuel_type from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000003'), 'Gasoline'::public.fuel_type, 'the PMS sets a missing fuel type');
select is((select count(*) from public.maintenance_checklist where service_id = '00000000-0000-4000-b1a0-000000000046'), 2::bigint, 'the checklist rows are saved');
select ok((select needs_repair from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000003'), 'Found a problem opens a reported problem');
select is((select next_due_km from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000003'), 10100, 'the PMS sets the next-due mileage');
select is((select last_pms_km from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000003'), 5000, 'the list knows the last PMS mileage');
select lives_ok($q$select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000003', '00000000-0000-4000-b1a0-000000000048',
  true, 'Repair', '2026-11-14', 'New wiper', null, null, '2030-01-01', true, '{}', 5200, 99000, null, null, null)$q$, 'a repair can be logged on the car');
select is((select next_due_km from public.maintenance_list() where id = '00000000-0000-4000-b1a0-000000000003'), 10100, 'a repair leaves the next-due mileage alone');
select lives_ok($q$select public.maintenance_correct_checklist('00000000-0000-4000-b1a0-000000000003', '00000000-0000-4000-b1a0-000000000046',
  '[{"position":1,"mark":"Found a problem","problem":"Oil leak"},{"position":2,"mark":"Done"}]')$q$, 'an admin corrects the marks');
select is((select count(*) from public.maintenance_problems where equipment_id = '00000000-0000-4000-b1a0-000000000003' and service_id is null and close_reason is null),
  2::bigint, 'a new Found a problem opens a problem and the old one stays open');
select lives_ok($q$select public.maintenance_correct_checklist('00000000-0000-4000-b1a0-000000000003', '00000000-0000-4000-b1a0-000000000046',
  '[{"position":2,"mark":"Found a problem"}]')$q$, 'marking a task found again reuses its problem');
select is((select count(*) from public.maintenance_problems where equipment_id = '00000000-0000-4000-b1a0-000000000003'), 2::bigint, 'no extra problem is opened');
select throws_ok($q$select public.maintenance_save_service('00000000-0000-4000-b1a0-000000000003', '00000000-0000-4000-b1a0-000000000047',
  true, 'Scheduled maintenance', '2026-11-14', 'PMS', null, null, null, true, '{}', 10100, 15100, 10000, 'Diesel',
  '[{"position":1,"task":"Engine oil","action":"Replace","mark":"Done"}]')$q$, '23514', null, 'a checklist must match the saved fuel type');
select throws_ok($q$delete from public.maintenance_checklist$q$, '42501', null, 'checklist rows cannot be deleted');
reset role;
select pg_temp.act_as(true, 'aal1');
select is((select count(*) from public.maintenance_equipment), 0::bigint, 'the authenticator step gates equipment reads');
select throws_ok($$select public.maintenance_set_state('00000000-0000-4000-b1a0-000000000001', 'archive')$$, '42501', null, 'the authenticator step gates writes');
reset role;
select pg_temp.act_as(false, 'aal2');
select is((select count(*) from storage.objects where bucket_id = 'maintenance'), 0::bigint, 'an admin without Maintenance View cannot see the file');
select throws_ok($$select public.maintenance_set_state('00000000-0000-4000-b1a0-000000000001', 'archive')$$, '42501', null, 'the starter Admin cannot archive equipment');
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.permission_grants (user_id, module, action)
  select a.user_id, 'maintenance', 'view' from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1;
select pg_temp.act_as(false, 'aal2');
select is((select count(*) from public.maintenance_list() where name in ('Test printer', 'Test truck')), 2::bigint, 'Maintenance View can read equipment');
select is((select count(*) from storage.objects where bucket_id = 'maintenance'
  and name like '%/00000000-0000-4000-b1a0-000000000031.pdf'), 1::bigint, 'Maintenance View can read another admin’s linked receipt');
select throws_ok($$select public.maintenance_close_report('00000000-0000-4000-b1a0-000000000001',
  '00000000-0000-4000-b1a0-000000000013', 'Test')$$, '42501', null, 'Maintenance View cannot edit reports');
select throws_ok($q$select public.maintenance_correct_checklist('00000000-0000-4000-b1a0-000000000003', '00000000-0000-4000-b1a0-000000000046',
  '[{"position":1,"mark":"Done"}]')$q$, '42501', null, 'Maintenance View cannot correct a checklist');
reset role;

select throws_ok($q$update public.maintenance_checklist set task = 'Other' where service_id = '00000000-0000-4000-b1a0-000000000046'$q$,
  '23514', null, 'a logged checklist keeps its tasks');
select * from finish();
rollback;
