-- INV-3, INV-4: categories, items and the balance view.
begin;
select plan(18);

create function pg_temp.act_as(p_super boolean) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select a.user_id from public.admin_accounts a join public.roles r on a.role_id = r.id
      where (case when p_super then r.is_super_admin else a.email = 'admin-test@example.test' end) and a.archived_at is null limit 1),
    'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

-- Each category is in one stockroom: Office Supplies in Office, the other eight in Materials.
select is((select count(*) from public.inventory_categories), 9::bigint, 'the migration adds the nine categories');
select is((select array_agg(name order by position) from public.inventory_categories where stockroom = 'Office'),
  array['Office Supplies'], 'Office Supplies is the only Office category');
select is((select array_agg(name order by position) from public.inventory_categories where stockroom = 'Materials'),
  array['Modular', 'Plastic', 'Seaming', 'Printing', 'Tarp', 'Bolts', 'Acrylic', 'Box'], 'the eight Materials categories');

-- The starter Admin has no Inventory permissions.
select pg_temp.act_as(false);
select is((select count(*) from public.inventory_categories), 0::bigint, 'without Inventory View no categories show');
select is((select count(*) from public.inventory_balances), 0::bigint, 'without Inventory View no balances show');
select throws_ok($$insert into public.inventory_items (category_id, name, unit)
  values (gen_random_uuid(), 'Test bolt', 'piece')$$,
  '42501', null, 'without Inventory Create an item cannot be added');
reset role;

select set_config('request.jwt.claims', '', true);
insert into public.permission_grants (user_id, module, action)
  select a.user_id, 'inventory', act from public.admin_accounts a join public.roles r on a.role_id = r.id,
    unnest(array['view', 'create']::public.app_action[]) act
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 2;

select pg_temp.act_as(false);
select lives_ok($$insert into public.inventory_items (category_id, name, unit)
  select id, 'Test bolt M99', 'piece' from public.inventory_categories where name = 'Bolts'$$,
  'Inventory Create adds an item');
select set_config('test.item', (select id::text from public.inventory_items where name = 'Test bolt M99'), true);
select throws_ok($$insert into public.inventory_items (category_id, name, unit)
  select id, ' test bolt m99 ', 'piece' from public.inventory_categories where name = 'Bolts'$$,
  '23505', null, 'the same name cannot be saved twice');
select lives_ok($$insert into public.inventory_items (category_id, name, size, unit)
  select id, 'Test bolt M99', '50 mm', 'piece' from public.inventory_categories where name = 'Bolts'$$,
  'the same name with a size is its own item');
select throws_ok($$insert into public.inventory_items (category_id, name, size, unit)
  select id, 'test bolt m99', ' 50 MM ', 'piece' from public.inventory_categories where name = 'Bolts'$$,
  '23505', null, 'the same name and size cannot be saved twice');
select throws_ok($$insert into public.inventory_items (category_id, name, unit)
  select id, 'Test bolt M98', ' ' from public.inventory_categories where name = 'Bolts'$$,
  '23514', null, 'an item needs a unit');
select is((select balance from public.inventory_balances where item_id = current_setting('test.item')::uuid),
  0::numeric, 'a new item has a balance of 0');
update public.inventory_items set name = 'Renamed' where id = current_setting('test.item')::uuid;
reset role;
select is((select name from public.inventory_items where id = current_setting('test.item')::uuid),
  'Test bolt M99', 'without Inventory Edit an item cannot be renamed');

select set_config('request.jwt.claims', '', true);
insert into public.permission_grants (user_id, module, action)
  select a.user_id, 'inventory', 'edit' from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1;

select pg_temp.act_as(false);
select lives_ok($$update public.inventory_items set name = 'Test bolt M97' where id = current_setting('test.item')::uuid$$,
  'Inventory Edit renames an item');
select throws_ok($$update public.inventory_items set archived_at = now() where id = current_setting('test.item')::uuid$$,
  '42501', null, 'Inventory Edit does not archive an item (INV-4: Archive does, inventory_item_archive.test.sql)');
select lives_ok($$update public.inventory_items set unit = 'box' where id = current_setting('test.item')::uuid$$,
  'Inventory Edit changes the unit before the first count (INV-4, inventory_item_edit.test.sql)');
select throws_ok($$delete from public.inventory_items where id = current_setting('test.item')::uuid$$,
  '42501', null, 'items cannot be deleted');
select throws_ok($$insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by)
  values (gen_random_uuid(), 'Receipt', 'Materials', '2026-11-27', auth.uid())$$,
  '42501', null, 'movements cannot be inserted directly');
reset role;

select * from finish();
rollback;
