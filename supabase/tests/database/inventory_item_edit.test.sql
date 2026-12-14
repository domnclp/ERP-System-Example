-- INV-4: Inventory Edit fixes an item's name, size, unit and category. The unit, or a category in the other
-- stockroom, locks at the item's first count and at a release that isn't cancelled.
begin;
select plan(14);

-- 'recorder' is the starter Admin with View and Create; 'editor' a new account with View and Edit.
create function pg_temp.act_as(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Manila')::date $$;
create function pg_temp.id(p_n text) returns uuid language sql as $$ select ('00000000-0000-4000-c6e0-0000000000' || p_n)::uuid $$;
create function pg_temp.category(p_name text) returns uuid language sql as $$ select id from public.inventory_categories where name = p_name $$;
create function pg_temp.photo(p_n text) returns text language sql as $$
  select 'movements/' || current_setting('test.recorder') || '/00000000-0000-4000-c6e0-0000000000' || p_n || '.jpg';
$$;

insert into public.inventory_items (id, category_id, name, size, unit)
  select pg_temp.id(v.n), pg_temp.category('Bolts'), v.name, v.size, 'piece' from (values
    ('01', 'Edit test blot', null), ('02', 'Edit test nut', '3 mm'), ('03', 'Edit test washer', null),
    ('04', 'Edit test pin', null), ('05', 'Edit test rivet', null)
  ) v(n, name, size);
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
select set_config('test.recorder', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.editor', 'c6e00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.editor')::uuid, 'item-editor@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.editor')::uuid, 'item-editor@example.test', 'Editor', role_id from public.admin_accounts
  where user_id = current_setting('test.recorder')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.recorder')::uuid, 'inventory', 'view'), (current_setting('test.recorder')::uuid, 'inventory', 'create'),
  (current_setting('test.editor')::uuid, 'inventory', 'view'), (current_setting('test.editor')::uuid, 'inventory', 'edit');
insert into storage.objects (bucket_id, name, metadata) values ('inventory', pg_temp.photo('11'), '{"mimetype":"image/jpeg"}');

-- Washer 03 is counted. Receipt 11: 10 pins and 10 rivets. Release 21: 1 pin. Release 22: 1 rivet, cancelled.
select pg_temp.act_as('recorder');
select public.inventory_save_count(pg_temp.id('31'), pg_temp.id('03'), 5);
select public.inventory_record_receipt(pg_temp.id('11'), pg_temp.today() - 3, 'Edit test supplier', 'Sales invoice', 'SI-E1',
  pg_temp.photo('11'), current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('04'), 'quantity', 10, 'total', 100),
    jsonb_build_object('item', pg_temp.id('05'), 'quantity', 10, 'total', 100)),
  p_supplier_address => 'Address', p_delivered_by_name => 'Supplier truck');
select public.inventory_record_issue(pg_temp.id('21'), 'Materials', pg_temp.today() - 2, current_setting('test.employee')::uuid, 'JO-1', null,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('04'), 'quantity', 1)));
select public.inventory_record_issue(pg_temp.id('22'), 'Materials', pg_temp.today() - 2, current_setting('test.employee')::uuid, 'JO-2', null,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('05'), 'quantity', 1)));

-- Without Inventory Edit, row security hides the item, so nothing changes.
update public.inventory_items set name = 'Edit test bolt', unit = 'box' where id = pg_temp.id('01');
reset role;
select is((select concat_ws(' ', name, unit) from public.inventory_items where id = pg_temp.id('01')), 'Edit test blot piece',
  'without Inventory Edit an item does not change');

select pg_temp.act_as('editor');
select public.inventory_cancel_movement(pg_temp.id('22'), 'Recorded twice');

-- Each field of an item with no count and no release.
update public.inventory_items set name = 'Edit test bolt' where id = pg_temp.id('01');
select is((select name from public.inventory_items where id = pg_temp.id('01')), 'Edit test bolt', 'Inventory Edit changes the name');
update public.inventory_items set size = '4 mm' where id = pg_temp.id('02');
select is((select size from public.inventory_items where id = pg_temp.id('02')), '4 mm', 'and the size');
update public.inventory_items set category_id = pg_temp.category('Modular') where id = pg_temp.id('01');
select is((select category_id from public.inventory_items where id = pg_temp.id('01')), pg_temp.category('Modular'), 'and the category');
update public.inventory_items set unit = 'box' where id = pg_temp.id('01');
select is((select unit from public.inventory_items where id = pg_temp.id('01')), 'box', 'and the unit before the first count and a release');
update public.inventory_items set category_id = pg_temp.category('Office Supplies') where id = pg_temp.id('01');
select is((select category_id from public.inventory_items where id = pg_temp.id('01')), pg_temp.category('Office Supplies'),
  'and a category in the other stockroom');

select throws_ok($$update public.inventory_items set name = 'Edit test nut', size = '4 MM' where id = pg_temp.id('01')$$,
  '23505', null, 'a name and size another item has is refused');

-- After the first count.
select throws_ok($$update public.inventory_items set unit = 'box' where id = pg_temp.id('03')$$,
  '23514', format('The unit and stockroom can''t change: this item was counted on %s.', to_char(pg_temp.today(), 'Mon FMDD, YYYY')),
  'the unit locks at the first count');
select throws_ok($$update public.inventory_items set category_id = pg_temp.category('Office Supplies') where id = pg_temp.id('03')$$,
  '23514', null, 'and so does a category in the other stockroom');
update public.inventory_items set category_id = pg_temp.category('Tarp') where id = pg_temp.id('03');
select is((select category_id from public.inventory_items where id = pg_temp.id('03')), pg_temp.category('Tarp'),
  'a category in the same stockroom still changes');
update public.inventory_items set name = 'Edit test flat washer' where id = pg_temp.id('03');
select is((select name from public.inventory_items where id = pg_temp.id('03')), 'Edit test flat washer', 'and so does the name');

-- After a release, and with only a cancelled release.
select throws_ok($$update public.inventory_items set unit = 'box' where id = pg_temp.id('04')$$,
  '23514', 'The unit and stockroom can''t change: this item was released.', 'the unit locks at a release');
select throws_ok($$update public.inventory_items set category_id = pg_temp.category('Office Supplies') where id = pg_temp.id('04')$$,
  '23514', null, 'and so does a category in the other stockroom');
update public.inventory_items set unit = 'box', category_id = pg_temp.category('Office Supplies') where id = pg_temp.id('05');
select is((select concat_ws(' ', unit, category_id) from public.inventory_items where id = pg_temp.id('05')),
  concat_ws(' ', 'box', pg_temp.category('Office Supplies')), 'a cancelled release does not lock them');
reset role;

select * from finish();
rollback;
