-- INV-5, INV-8: receipts, suppliers, the stock card and the inventory bucket.
begin;
select plan(49);

create function pg_temp.act_as() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select a.user_id from public.admin_accounts a join public.roles r on a.role_id = r.id
      where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1),
    'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

-- p_photo is the file name inside the recorder's own folder.
create function pg_temp.receipt(p_id text, p_supplier text, p_number text, p_photo text, p_lines jsonb) returns void language sql as $$
  select public.inventory_record_receipt(p_id::uuid, (now() at time zone 'Asia/Manila')::date, p_supplier,
    'Sales invoice', p_number, case when p_photo is null then null else 'movements/' || auth.uid() || '/' || p_photo end,
    current_setting('test.employee')::uuid, p_lines, p_supplier_address => 'Test address');
$$;

select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
-- Fresh items, so the local test data's history (INV-17) doesn't change their balances.
insert into public.inventory_items (id, category_id, name, unit)
  select v.id, c.id, v.name, v.unit from public.inventory_categories c
  join (values ('00000000-0000-4000-c5b1-000000000001'::uuid, 'Bolts', 'Receipts test bolt', 'piece'),
    ('00000000-0000-4000-c5b1-000000000002'::uuid, 'Office Supplies', 'Receipts test office', 'ream')) v(id, category, name, unit) on c.name = v.category;
select set_config('test.item', '00000000-0000-4000-c5b1-000000000001', true);
select set_config('test.office', '00000000-0000-4000-c5b1-000000000002', true);
select set_config('test.bolts', (select id::text from public.inventory_categories where name = 'Bolts'), true);
select set_config('test.office_before', (select balance::text from public.inventory_balances where item_id = current_setting('test.office')::uuid), true);
select set_config('test.before', (select balance::text from public.inventory_balances where item_id = current_setting('test.item')::uuid), true);

-- The starter Admin has no Inventory permissions.
select pg_temp.act_as();
select throws_ok($$insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-c1a0-000000000001.jpg', '{"mimetype":"image/jpeg"}')$$,
  '42501', null, 'without Inventory Create a photo cannot be uploaded');
select throws_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000011', 'Test Hardware', 'SI-1',
  '00000000-0000-4000-c1a0-000000000001.jpg', '[]')$$, '42501', null, 'without Inventory Create a receipt cannot be recorded');
reset role;

select set_config('request.jwt.claims', '', true);
insert into public.permission_grants (user_id, module, action)
  select a.user_id, 'inventory', act from public.admin_accounts a join public.roles r on a.role_id = r.id,
    unnest(array['view', 'create', 'edit']::public.app_action[]) act
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 3;

select pg_temp.act_as();
select lives_ok($$insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-c1a0-000000000001.jpg', '{"mimetype":"image/jpeg"}'),
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-c1a0-000000000002.pdf', '{"mimetype":"application/pdf"}')$$,
  'Inventory Create uploads a photo to its own folder');
select throws_ok($$insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-c1a0-000000000003.gif', '{"mimetype":"image/gif"}')$$,
  '42501', null, 'a GIF cannot be uploaded');
select is((select count(*) from storage.objects where bucket_id = 'inventory' and name like '%/00000000-0000-4000-c1a0-%'), 0::bigint,
  'an unlinked photo cannot be viewed');

-- Refusals.
select throws_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000011', 'Test Hardware', 'SI-1', null,
  jsonb_build_array(jsonb_build_object('item', current_setting('test.item'), 'quantity', 5, 'total', 100)))$$,
  '23514', 'Attach a photo of the proof of purchase.', 'a receipt needs a photo');
select throws_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000011', ' ', 'SI-1', '00000000-0000-4000-c1a0-000000000001.jpg',
  jsonb_build_array(jsonb_build_object('item', current_setting('test.item'), 'quantity', 5, 'total', 100)))$$,
  '23514', 'Enter the supplier.', 'a receipt needs a supplier');
select throws_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000011', 'Test Hardware', '', '00000000-0000-4000-c1a0-000000000001.jpg',
  jsonb_build_array(jsonb_build_object('item', current_setting('test.item'), 'quantity', 5, 'total', 100)))$$,
  '23514', 'Choose the proof of purchase and enter its number.', 'a receipt needs a proof number');
select throws_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000011', 'Test Hardware', 'SI-1', '00000000-0000-4000-c1a0-000000000001.jpg', '[]')$$,
  '23514', 'Add at least one line.', 'a receipt needs a line');
select throws_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000011', 'Test Hardware', 'SI-1', '00000000-0000-4000-c1a0-000000000009.jpg',
  jsonb_build_array(jsonb_build_object('item', current_setting('test.item'), 'quantity', 5, 'total', 100)))$$,
  '23514', null, 'a photo that was never uploaded is refused');

-- All or nothing: a bad second line leaves no movement, supplier or new item.
select throws_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000011', 'Test Hardware', 'SI-1', '00000000-0000-4000-c1a0-000000000001.jpg',
  jsonb_build_array(
    jsonb_build_object('item', current_setting('test.item'), 'quantity', 5, 'total', 100),
    jsonb_build_object('name', 'Test washer M99', 'category', current_setting('test.bolts'), 'unit', 'piece', 'quantity', 0, 'total', 10)))$$,
  '23514', null, 'a line with quantity 0 refuses the whole receipt');
select is((select count(*) from public.inventory_movements where id = '00000000-0000-4000-c1a0-000000000011'), 0::bigint, 'the refused receipt saved no movement');
select is((select count(*) from public.inventory_suppliers where name = 'Test Hardware'), 0::bigint, 'the refused receipt saved no supplier');

-- A receipt with Materials and Office items, and a new item.
select lives_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000011', 'Test Hardware', 'SI-1', '00000000-0000-4000-c1a0-000000000001.jpg',
  jsonb_build_array(
    jsonb_build_object('item', current_setting('test.item'), 'quantity', 5.25, 'total', 105.50),
    jsonb_build_object('name', 'Test washer M99', 'category', current_setting('test.bolts'), 'unit', 'piece', 'quantity', 100, 'total', 250),
    jsonb_build_object('item', current_setting('test.office'), 'quantity', 3, 'total', 45)))$$,
  'Inventory Create records a receipt with three lines');
select is((select balance from public.inventory_balances where item_id = current_setting('test.office')::uuid),
  current_setting('test.office_before')::numeric + 3, 'an Office item on the same receipt goes up too');
select is((select balance from public.inventory_balances where item_id = current_setting('test.item')::uuid),
  current_setting('test.before')::numeric + 5.25, 'the receipt raises the balance');
select is((select b.balance from public.inventory_balances b join public.inventory_items i on i.id = b.item_id where i.name = 'Test washer M99'),
  100::numeric, 'the new item is added with its quantity');
select is((select count(*) from public.inventory_suppliers where name = 'Test Hardware'), 1::bigint, 'the typed supplier is added');
select lives_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000011', 'Test Hardware', 'SI-1', '00000000-0000-4000-c1a0-000000000001.jpg',
  jsonb_build_array(jsonb_build_object('item', current_setting('test.item'), 'quantity', 5.25, 'total', 105.50)))$$,
  'saving the same receipt twice is harmless');
select is((select count(*) from public.inventory_movement_lines where item_id = current_setting('test.item')::uuid), 1::bigint,
  'the second save added nothing');

-- Delivered by: our driver or an outside delivery, never both.
create function pg_temp.delivered(p_id text, p_driver uuid, p_name text, p_photo text) returns void language sql as $$
  select public.inventory_record_receipt(p_id::uuid, (now() at time zone 'Asia/Manila')::date, 'Test Hardware', 'Sales invoice', 'SI-4',
    'movements/' || auth.uid() || '/' || p_photo, current_setting('test.employee')::uuid,
    jsonb_build_array(jsonb_build_object('item', current_setting('test.item'), 'quantity', 1, 'total', 10)), p_driver, p_name, 'Test address');
$$;
insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-d1a0-000000000004.jpg', '{"mimetype":"image/jpeg"}'),
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-d1a0-000000000005.jpg', '{"mimetype":"image/jpeg"}');
select throws_ok($$select pg_temp.delivered('00000000-0000-4000-d1a0-000000000014', current_setting('test.employee')::uuid, 'Lalamove',
  '00000000-0000-4000-d1a0-000000000004.jpg')$$, '23514', 'Choose our driver or enter the outside delivery, not both.', 'a receipt has one delivery, not both');
select lives_ok($$select pg_temp.delivered('00000000-0000-4000-d1a0-000000000014', current_setting('test.employee')::uuid, null,
  '00000000-0000-4000-d1a0-000000000004.jpg')$$, 'a receipt records our driver');
select lives_ok($$select pg_temp.delivered('00000000-0000-4000-d1a0-000000000015', null, ' Lalamove ',
  '00000000-0000-4000-d1a0-000000000005.jpg')$$, 'a receipt records an outside delivery');
select is((select array_agg(coalesce(delivered_by::text = current_setting('test.employee'), false)::text || ' ' || coalesce(delivered_by_name, '-') order by id)
  from public.inventory_movements where id::text like '00000000-0000-4000-d1a0-%'), array['true -', 'false Lalamove'], 'each receipt keeps who delivered it');
-- INV-5: a supplier's details. A new supplier, or a saved one with no address, needs an address;
-- a given phone or contact person fills only an empty field.
create function pg_temp.supplied(p_id text, p_supplier text, p_photo text, p_address text, p_phone text, p_contact text) returns void language sql as $$
  select public.inventory_record_receipt(p_id::uuid, (now() at time zone 'Asia/Manila')::date, p_supplier, 'Sales invoice', 'SI-5',
    'movements/' || auth.uid() || '/' || p_photo, current_setting('test.employee')::uuid,
    jsonb_build_array(jsonb_build_object('item', current_setting('test.item'), 'quantity', 1, 'total', 10)), null, null, p_address, p_phone, p_contact);
$$;
insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-e1a0-000000000006.jpg', '{"mimetype":"image/jpeg"}'),
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-e1a0-000000000007.jpg', '{"mimetype":"image/jpeg"}'),
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-e1a0-000000000008.jpg', '{"mimetype":"image/jpeg"}');
select throws_ok($$select pg_temp.supplied('00000000-0000-4000-e1a0-000000000016', 'Test Lumber', '00000000-0000-4000-e1a0-000000000006.jpg', ' ', '0917', 'Ana')$$,
  '23514', 'Enter the supplier''s address.', 'a new supplier needs an address');
select is((select count(*) from public.inventory_suppliers where name = 'Test Lumber'), 0::bigint, 'the refused receipt saved no supplier');
select is((select count(*) from public.inventory_movements where id = '00000000-0000-4000-e1a0-000000000016'), 0::bigint, 'the refused receipt saved no movement');
select throws_ok($$select pg_temp.supplied('00000000-0000-4000-e1a0-000000000016', 'Test Lumber', '00000000-0000-4000-e1a0-000000000006.jpg', repeat('a', 201), null, null)$$,
  '23514', 'Keep the address under 200 characters.', 'a long address is refused');
select throws_ok($$select pg_temp.supplied('00000000-0000-4000-e1a0-000000000016', 'Test Lumber', '00000000-0000-4000-e1a0-000000000006.jpg', 'Sample City', repeat('1', 41), null)$$,
  '23514', 'Keep the phone number under 40 characters.', 'a long phone number is refused');
select throws_ok($$select pg_temp.supplied('00000000-0000-4000-e1a0-000000000016', 'Test Lumber', '00000000-0000-4000-e1a0-000000000006.jpg', 'Sample City', null, repeat('a', 121))$$,
  '23514', 'Keep the contact person under 120 characters.', 'a long contact person is refused');
select lives_ok($$select pg_temp.supplied('00000000-0000-4000-e1a0-000000000016', 'Test Lumber', '00000000-0000-4000-e1a0-000000000006.jpg', ' Sample City ', ' 0917 ', null)$$,
  'a new supplier is saved with its address');
select is((select address || ' ' || phone || ' ' || coalesce(contact_person, '-') from public.inventory_suppliers where name = 'Test Lumber'),
  'Sample City 0917 -', 'the new supplier keeps its address and phone');

-- A supplier saved before addresses existed.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.inventory_suppliers (name) values ('Test Old Supplier');
select pg_temp.act_as();
select throws_ok($$select pg_temp.supplied('00000000-0000-4000-e1a0-000000000017', 'test old supplier', '00000000-0000-4000-e1a0-000000000007.jpg', null, null, null)$$,
  '23514', 'Enter the supplier''s address.', 'a saved supplier with no address needs one');
select lives_ok($$select pg_temp.supplied('00000000-0000-4000-e1a0-000000000017', 'test old supplier', '00000000-0000-4000-e1a0-000000000007.jpg', 'Sample Town', null, 'Ben')$$,
  'a saved supplier gets its address from the receipt');
select is((select address || ' ' || contact_person from public.inventory_suppliers where name = 'Test Old Supplier'), 'Sample Town Ben', 'the address and contact person are filled in');
select lives_ok($$select pg_temp.supplied('00000000-0000-4000-e1a0-000000000018', 'Test Old Supplier', '00000000-0000-4000-e1a0-000000000008.jpg', 'Other Town', '0918', 'Cora')$$,
  'a saved supplier with an address needs nothing more');
select is((select address || ' ' || phone || ' ' || contact_person from public.inventory_suppliers where name = 'Test Old Supplier'), 'Sample Town 0918 Ben',
  'only the empty phone is filled; the address and contact person stay');
reset role;
select throws_ok($$update public.inventory_suppliers set address = null where name = 'Test Old Supplier'$$,
  '23514', 'A supplier''s address can''t be cleared. Enter the new address instead.', 'a filled address cannot be cleared');
select pg_temp.act_as();
select lives_ok($$update public.inventory_suppliers set archived_at = now() where name = 'Test Hardware'$$,
  'Inventory Edit archives a supplier');
select throws_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000013', ' test hardware ', 'SI-3', '00000000-0000-4000-c1a0-000000000002.pdf',
  jsonb_build_array(jsonb_build_object('item', current_setting('test.item'), 'quantity', 1, 'total', 1)))$$,
  '23514', 'This supplier is archived. Restore it on Suppliers, then try again.', 'an archived supplier cannot be on a new receipt');
reset role;

-- INV-5, INV-16: Inventory Edit edits a supplier's details. A rename shows on every receipt, since they link by id.
select pg_temp.act_as();
select lives_ok($$update public.inventory_suppliers set name = 'Test Old Supplier Inc.', address = 'Binangonan', phone = '0919', contact_person = 'Dina'
  where name = 'Test Old Supplier'$$, 'Inventory Edit edits a supplier''s name, address, phone and contact person');
select is((select name || ' ' || address || ' ' || phone || ' ' || contact_person from public.inventory_suppliers where name = 'Test Old Supplier Inc.'),
  'Test Old Supplier Inc. Binangonan 0919 Dina', 'the supplier''s new details are saved');
select throws_ok($$update public.inventory_suppliers set address = null where name = 'Test Old Supplier Inc.'$$,
  '23514', 'A supplier''s address can''t be cleared. Enter the new address instead.', 'Inventory Edit cannot clear a filled address');
select throws_ok($$update public.inventory_suppliers set name = ' test lumber ' where name = 'Test Old Supplier Inc.'$$,
  '23505', null, 'a name another supplier has is refused');
reset role;
select set_config('request.jwt.claims', '', true);
delete from public.permission_grants where module = 'inventory' and action = 'edit';
select pg_temp.act_as();
select is_empty($$update public.inventory_suppliers set phone = '0000' where name = 'Test Lumber' returning id$$,
  'without Inventory Edit a supplier is not changed');
reset role;

-- View only: reads the stock card and the linked photo, records nothing.
select set_config('request.jwt.claims', '', true);
delete from public.permission_grants where module = 'inventory' and action = 'create';
select pg_temp.act_as();
select is((select array_agg(quantity::text || ' ' || supplier || ' ' || (recorded_by is not null)::text order by quantity desc, supplier)
  from public.inventory_stock_card(current_setting('test.item')::uuid)), array['5.25 Test Hardware true', '1.00 Test Hardware true', '1.00 Test Hardware true',
  '1.00 Test Lumber true', '1.00 Test Old Supplier Inc. true', '1.00 Test Old Supplier Inc. true'],
  'the stock card shows the receipt with its supplier and recorder');
select is((select count(*) from storage.objects where bucket_id = 'inventory' and name like '%/00000000-0000-4000-c1a0-%'), 1::bigint, 'Inventory View opens the linked photo');
select throws_ok($$select pg_temp.receipt('00000000-0000-4000-c1a0-000000000012', 'Test Hardware', 'SI-2', '00000000-0000-4000-c1a0-000000000002.pdf',
  jsonb_build_array(jsonb_build_object('item', current_setting('test.item'), 'quantity', 1, 'total', 1)))$$,
  '42501', null, 'Inventory View cannot record a receipt');
select throws_ok($$delete from public.inventory_suppliers$$, '42501', null, 'suppliers cannot be deleted');
reset role;

select * from finish();
rollback;
