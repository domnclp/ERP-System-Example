-- INV-9: moving a receipt or release line to another item, removing a line, and the count lock on both items.
begin;
select plan(26);

-- 'recorder' is the starter Admin with View and Create; 'editor' a new account with View and Edit.
create function pg_temp.act_as(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Manila')::date $$;
create function pg_temp.id(p_n text) returns uuid language sql as $$ select ('00000000-0000-4000-c4b0-0000000000' || p_n)::uuid $$;
create function pg_temp.photo(p_n text) returns text language sql as $$
  select 'movements/' || current_setting('test.recorder') || '/00000000-0000-4000-c4b0-0000000000' || p_n || '.jpg';
$$;
-- The line of movement p_movement that holds item p_item.
create function pg_temp.line(p_movement text, p_item text) returns uuid language sql as $$
  select id from public.inventory_movement_lines where movement_id = pg_temp.id(p_movement) and item_id = pg_temp.id(p_item) limit 1;
$$;
-- Changes only the lines in p_lines; every other field stays.
create function pg_temp.change(p_movement text, p_lines jsonb) returns void language sql as $$
  select public.inventory_change_movement(m.id, m.moved_on, m.employee_id, m.job_order_number, m.proof_number, null, p_lines,
    m.supplier_id, m.proof_kind, m.delivered_by, m.delivered_by_name, m.reason)
  from public.inventory_movements m where m.id = pg_temp.id(p_movement);
$$;
-- Moves the line of p_movement holding p_from to p_to, keeping its quantity and price.
create function pg_temp.move(p_movement text, p_from text, p_to text) returns void language sql as $$
  select pg_temp.change(p_movement, jsonb_build_array(jsonb_build_object('id', l.id, 'quantity', l.quantity, 'total', l.line_total,
    'item', pg_temp.id(p_to)))) from public.inventory_movement_lines l where l.id = pg_temp.line(p_movement, p_from);
$$;
create function pg_temp.remove(p_movement text, p_item text) returns void language sql as $$
  select pg_temp.change(p_movement, jsonb_build_array(jsonb_build_object('id', pg_temp.line(p_movement, p_item), 'remove', true)));
$$;
create function pg_temp.balance(p_item text) returns numeric language sql as $$
  select balance from public.inventory_balances where item_id = pg_temp.id(p_item);
$$;

insert into public.inventory_items (id, category_id, name, size, unit)
  select pg_temp.id(v.n), c.id, v.name, v.size, 'piece' from (values
    ('01', 'Tarp', 'Lines test tarp whte', '6 ft'), ('02', 'Tarp', 'Lines test tarp white', '6 ft'),
    ('03', 'Office Supplies', 'Lines test pen', null), ('04', 'Tarp', 'Lines test old tarp', null), ('05', 'Tarp', 'Lines test rope', null)
  ) v(n, category, name, size) join public.inventory_categories c on c.name = v.category;
update public.inventory_items set archived_at = now() where id = pg_temp.id('04');
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
select set_config('test.recorder', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.editor', 'c4b00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.editor')::uuid, 'lines-editor@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.editor')::uuid, 'lines-editor@example.test', 'Editor', role_id from public.admin_accounts
  where user_id = current_setting('test.recorder')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.recorder')::uuid, 'inventory', 'view'), (current_setting('test.recorder')::uuid, 'inventory', 'create'),
  (current_setting('test.editor')::uuid, 'inventory', 'view'), (current_setting('test.editor')::uuid, 'inventory', 'edit');
insert into storage.objects (bucket_id, name, metadata)
  select 'inventory', pg_temp.photo(n), '{"mimetype":"image/jpeg"}' from unnest(array['11', '12']) n;

-- Receipt 11: 10 tarp whte and 6 tarp white. Receipt 12: 20 pens and 10 rope. Release 21: 4 tarp whte.
-- Release 22: 2 tarp white and 1 rope, 1 tarp white back from the job.
select pg_temp.act_as('recorder');
select public.inventory_record_receipt(pg_temp.id('11'), pg_temp.today() - 5, 'Lines test supplier', 'Sales invoice', 'SI-L1',
  pg_temp.photo('11'), current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('01'), 'quantity', 10, 'total', 500),
    jsonb_build_object('item', pg_temp.id('02'), 'quantity', 6, 'total', 300)),
  p_supplier_address => 'Address', p_delivered_by_name => 'Supplier truck');
select public.inventory_record_receipt(pg_temp.id('12'), pg_temp.today() - 5, 'Lines test supplier', 'Sales invoice', 'SI-L2',
  pg_temp.photo('12'), current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('03'), 'quantity', 20, 'total', 200),
    jsonb_build_object('item', pg_temp.id('05'), 'quantity', 10, 'total', 100)),
  p_delivered_by_name => 'Supplier truck');
select public.inventory_record_issue(pg_temp.id('21'), 'Materials', pg_temp.today() - 3, current_setting('test.employee')::uuid, 'JO-1', null,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('01'), 'quantity', 4)));
select public.inventory_record_issue(pg_temp.id('22'), 'Materials', pg_temp.today() - 3, current_setting('test.employee')::uuid, 'JO-2', null,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('02'), 'quantity', 2), jsonb_build_object('item', pg_temp.id('05'), 'quantity', 1)));
select public.inventory_record_return(pg_temp.id('31'), pg_temp.id('22'), pg_temp.today() - 2, null, null,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('02'), 'quantity', 1)));
reset role;

select pg_temp.act_as('editor');
-- Moving a receipt's line.
select throws_like($$select pg_temp.move('11', '01', '02')$$, 'Changing this item leaves Lines test tarp whte 6 ft below 0 on %',
  'a line can''t move while its old item would go below 0');
select lives_ok($$select pg_temp.move('21', '01', '02')$$, 'a release line moves to another item in its stockroom');
select lives_ok($$select pg_temp.move('11', '01', '02')$$, 'then the receipt line moves to the right item');
select is(pg_temp.balance('01'), 0.00, 'the duplicate has nothing left');
select is(pg_temp.balance('02'), 11.00, 'the right item has the stock: 10 + 6 - 4 - 2 + 1');
select is((select line_total from public.inventory_movement_lines where movement_id = pg_temp.id('11') and quantity = 10), 500.00,
  'the moved line keeps its quantity and price');
select is((select c.old ->> 'item' from public.inventory_changes c where c.line_id = (select id from public.inventory_movement_lines
  where movement_id = pg_temp.id('11') and quantity = 10)), 'Lines test tarp whte 6 ft', 'the log keeps the old item''s name and size');
select is((select array[c.old ->> 'item', c.new ->> 'item'] from public.inventory_stock_card_changes(pg_temp.id('02')) c
  where c.movement_id = pg_temp.id('11')), array['Lines test tarp whte 6 ft', 'Lines test tarp white 6 ft'],
  'the change reads from the old item to the new one');
select is((select count(*) from public.inventory_stock_card(pg_temp.id('01'))), 0::bigint, 'the duplicate''s stock card is empty');

-- An item that can't be picked.
select throws_ok($$select pg_temp.move('21', '02', '03')$$, '23514', 'Choose an active item from the Materials stockroom on every line.',
  'a release line stays in its stockroom');
select throws_ok($$select pg_temp.move('21', '02', '04')$$, '23514', 'Choose an active item from the Materials stockroom on every line.',
  'a release line can''t pick an archived item');
select throws_ok($$select pg_temp.move('12', '03', '04')$$, '23514', 'Choose an active item on every line.',
  'a receipt line can''t pick an archived item');
select lives_ok($$select pg_temp.move('12', '03', '01')$$, 'a receipt line picks an item from either stockroom');
select lives_ok($$select pg_temp.move('12', '01', '03')$$, 'and back');
select throws_ok($$select pg_temp.move('31', '02', '05')$$, '23514', 'Only a receipt''s or release''s line changes its item or is removed.',
  'a return''s line keeps its item');

-- Removing a line.
select throws_ok($$select pg_temp.move('22', '02', '05')$$, '23514',
  'Some Lines test tarp white 6 ft already came back on this release. Cancel the return first.', 'a returned item''s line keeps its item');
select throws_ok($$select pg_temp.remove('22', '02')$$, '23514',
  'Some Lines test tarp white 6 ft already came back on this release. Cancel the return first.', 'and isn''t removed');
select lives_ok($$select pg_temp.remove('22', '05')$$, 'a line is removed while another stays');
select is(pg_temp.balance('05'), 10.00, 'the removed line counts for nothing');
select throws_ok($$select pg_temp.remove('22', '02')$$, '23514', 'Keep at least one line. To undo the whole movement, cancel it.',
  'a movement''s last line isn''t removed');
select throws_ok($$select pg_temp.change('11', (select jsonb_agg(jsonb_build_object('id', id, 'remove', true))
  from public.inventory_movement_lines where movement_id = pg_temp.id('11')))$$, '23514',
  'Keep at least one line. To undo the whole movement, cancel it.', 'nor every line at once');
select lives_ok($$select pg_temp.remove('12', '03')$$, 'a receipt line is removed');
select is((select c.old -> 'removed' from public.inventory_stock_card_changes(pg_temp.id('05')) c where c.movement_id = pg_temp.id('12')),
  '{"item": "Lines test pen", "unit": "piece", "quantity": 20.00, "line_total": 200.00}'::jsonb,
  'the log keeps the removed line''s item, quantity and price, on the movement''s other lines');
reset role;

-- A count of the tarp white after them locks a line moving to it, from it, or its removal.
select pg_temp.act_as('recorder');
select public.inventory_save_count(pg_temp.id('51'), pg_temp.id('02'), pg_temp.balance('02'));
reset role;
select set_config('request.jwt.claims', '', true);
update public.inventory_counts set counted_at = counted_at + interval '1 hour' where id = pg_temp.id('51');

select pg_temp.act_as('editor');
select throws_like($$select pg_temp.move('12', '05', '02')$$, 'This movement is locked: Lines test tarp white 6 ft was counted on %',
  'the new item''s count locks a line''s item');
select throws_like($$select pg_temp.move('11', '02', '01')$$, 'This movement is locked: Lines test tarp white 6 ft was counted on %',
  'and the old item''s count');
select throws_like($$select pg_temp.remove('11', '02')$$, 'This movement is locked: Lines test tarp white 6 ft was counted on %',
  'and a line''s removal');
reset role;

select * from finish();
rollback;
