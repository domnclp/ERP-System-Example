-- Security week ticket 03: a changed file path can't put a file in another admin's folder,
-- or link another admin's file to a record. Reading needs a linked file (inventory_receipts, maintenance).
begin;
select plan(6);

create function pg_temp.act_as(p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select id from auth.users where email = p_email), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

-- Another admin's uploads, put there as trusted code.
select set_config('test.other', (select id::text from auth.users where email = 'admin-test@example.test'), true);
insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || current_setting('test.other') || '/00000000-0000-4000-f1a0-000000000001.jpg', '{"mimetype":"image/jpeg"}'),
  ('maintenance', 'photos/' || current_setting('test.other') || '/00000000-0000-4000-f1a0-000000000002.jpg', '{"mimetype":"image/jpeg"}');

-- The Super Admin holds every permission, so only the path stops them.
select pg_temp.act_as('super-admin-test@example.test');
select lives_ok($$insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-f1a0-000000000006.jpg', '{"mimetype":"image/jpeg"}')$$,
  'the Super Admin uploads into their own folder');
select throws_ok($$insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || current_setting('test.other') || '/00000000-0000-4000-f1a0-000000000003.jpg', '{"mimetype":"image/jpeg"}')$$,
  '42501', null, 'an inventory photo cannot be uploaded into another admin''s folder');
select throws_ok($$insert into storage.objects (bucket_id, name, metadata) values
  ('maintenance', 'photos/' || current_setting('test.other') || '/00000000-0000-4000-f1a0-000000000004.jpg', '{"mimetype":"image/jpeg"}')$$,
  '42501', null, 'a maintenance photo cannot be uploaded into another admin''s folder');
select throws_ok($$insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || auth.uid() || '/../' || current_setting('test.other') || '/00000000-0000-4000-f1a0-000000000005.jpg', '{"mimetype":"image/jpeg"}')$$,
  '42501', null, 'a path with .. is refused');
select throws_ok($$select public.inventory_record_receipt('00000000-0000-4000-f1a0-000000000011', (now() at time zone 'Asia/Manila')::date,
  'Test Hardware', 'Sales invoice', 'SI-F1', 'movements/' || current_setting('test.other') || '/00000000-0000-4000-f1a0-000000000001.jpg',
  (select id from public.employees where archived_at is null and status = 'active' order by id limit 1),
  jsonb_build_array(jsonb_build_object('item', (select id from public.inventory_items where archived_at is null order by id limit 1), 'quantity', 1, 'total', 1)),
  p_supplier_address => 'Test address')$$,
  '23514', 'The photo could not be verified. Choose the file again.', 'a receipt cannot link another admin''s photo');
select throws_ok($$select public.maintenance_save_equipment('00000000-0000-4000-f1a0-000000000021', true, 'Test path printer', 'Printer',
  null, null, null, null, 'photos/' || current_setting('test.other') || '/00000000-0000-4000-f1a0-000000000002.jpg', true, null, null, null)$$,
  '23514', 'The file could not be verified. Choose the file again.', 'equipment cannot link another admin''s photo');
reset role;

select * from finish();
rollback;
