-- INV-12: the opening unit cost, and its guard.
begin;
select plan(9);

-- 'recorder' is the starter Admin with View and Create; 'editor' a new account with View and Edit.
create function pg_temp.act_as(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;
create function pg_temp.id(p_n text) returns uuid language sql as $$ select ('00000000-0000-4000-c4b0-0000000000' || p_n)::uuid $$;
create function pg_temp.cost(p_item text, p_cost numeric) returns void language sql as $$
  select public.inventory_set_opening_cost(pg_temp.id(p_item), p_cost);
$$;
create function pg_temp.line_total(p_item text, p_reason text) returns numeric language sql as $$
  select l.line_total from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    where l.item_id = pg_temp.id(p_item) and m.reason = p_reason;
$$;

insert into public.inventory_items (id, category_id, name, unit)
  select v.id, c.id, v.name, 'piece' from public.inventory_categories c,
    (values (pg_temp.id('01'), 'Opening cost test bolt')) v(id, name)
  where c.name = 'Bolts';
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
select set_config('test.recorder', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.editor', 'c4b00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.editor')::uuid, 'opening-editor@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.editor')::uuid, 'opening-editor@example.test', 'Opening Editor', role_id from public.admin_accounts
  where user_id = current_setting('test.recorder')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.recorder')::uuid, 'inventory', 'view'), (current_setting('test.recorder')::uuid, 'inventory', 'create'),
  (current_setting('test.editor')::uuid, 'inventory', 'view'), (current_setting('test.editor')::uuid, 'inventory', 'edit');
insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || current_setting('test.recorder') || '/' || pg_temp.id('11') || '.jpg', '{"mimetype":"image/jpeg"}');

-- The first count of 3 is the opening balance; a second count of 2 is a count difference of −1.
select pg_temp.act_as('recorder');
select public.inventory_save_count(pg_temp.id('21'), pg_temp.id('01'), 3);
select public.inventory_save_count(pg_temp.id('22'), pg_temp.id('01'), 2.95);
select throws_ok($$select pg_temp.cost('01', 10)$$, '42501', null, 'without Inventory Edit the opening unit cost cannot be set');
reset role;

select pg_temp.act_as('editor');
select throws_ok($$select pg_temp.cost('01', 10.335)$$, '23514', 'Enter the unit cost in pesos and centavos: 0 or more.',
  'a unit cost with more than 2 decimals is refused');
select lives_ok($$select pg_temp.cost('01', 12.50)$$, 'Inventory Edit sets the opening unit cost while the item has no receipt');
select is(pg_temp.line_total('01', 'Opening balance'), 37.50, 'as the opening line''s total: 3 × 12.50');
select lives_ok($$select pg_temp.cost('01', 12)$$, 'and changes it');
select is(pg_temp.line_total('01', 'Opening balance'), 36.00, 'to 3 × 12');
reset role;

select set_config('request.jwt.claims', '', true);
select throws_ok($$update public.inventory_movement_lines set line_total = 1 where id = (
    select l.id from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    where l.item_id = pg_temp.id('01') and m.reason = 'Count difference')$$,
  '23514', 'Only an opening balance takes a unit cost.', 'a count difference takes no price, even from trusted code');

select pg_temp.act_as('recorder');
select public.inventory_record_receipt(pg_temp.id('11'), (now() at time zone 'Asia/Manila')::date, 'Opening test supplier', 'Sales invoice',
  'SI-11', 'movements/' || current_setting('test.recorder') || '/' || pg_temp.id('11') || '.jpg', current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('01'), 'quantity', 5, 'total', 70)), p_supplier_address => 'Sample City');
reset role;

select pg_temp.act_as('editor');
select throws_ok($$select pg_temp.cost('01', 15)$$, '23514', 'The opening unit cost is fixed once the item has a receipt.',
  'the opening unit cost is fixed once the item has a receipt');
select public.inventory_cancel_movement(pg_temp.id('11'), 'Saved by mistake');
select lives_ok($$select pg_temp.cost('01', 15)$$, 'a cancelled receipt leaves it open to change');
reset role;

select * from finish();
rollback;
