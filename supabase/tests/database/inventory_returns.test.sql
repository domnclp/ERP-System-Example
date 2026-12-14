-- INV-7: returns to supplier, returns from job and write-offs, with their limits.
begin;
select plan(25);

create function pg_temp.act_as() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select a.user_id from public.admin_accounts a join public.roles r on a.role_id = r.id
      where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1),
    'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

create function pg_temp.photo(p_name text) returns text language sql as $$
  select 'movements/' || auth.uid() || '/00000000-0000-4000-c1a0-0000000000' || p_name || '.jpg';
$$;
create function pg_temp.line(p_item text, p_quantity numeric) returns jsonb language sql as $$
  select jsonb_build_object('item', current_setting('test.' || p_item), 'quantity', p_quantity);
$$;
create function pg_temp.give_back(p_id text, p_linked text, p_lines jsonb, p_date date default (now() at time zone 'Asia/Manila')::date)
returns public.inventory_movement_kind language sql as $$
  select public.inventory_record_return(('00000000-0000-4000-c1a0-0000000000' || p_id)::uuid,
    ('00000000-0000-4000-c1a0-0000000000' || p_linked)::uuid, p_date, ' Torn ', null, p_lines);
$$;
create function pg_temp.write_off(p_id text, p_quantity numeric, p_reason text, p_photo text) returns void language sql as $$
  select public.inventory_record_write_off(('00000000-0000-4000-c1a0-0000000000' || p_id)::uuid, current_setting('test.bolt')::uuid,
    (now() at time zone 'Asia/Manila')::date, p_quantity, p_reason, p_photo);
$$;

select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
-- Fresh items, so the local test data's history (INV-17) doesn't change their balances.
insert into public.inventory_items (id, category_id, name, unit)
  select v.id, c.id, v.name, v.unit from public.inventory_categories c
  join (values ('00000000-0000-4000-c5b3-000000000001'::uuid, 'Bolts', 'Returns test bolt', 'piece'),
    ('00000000-0000-4000-c5b3-000000000002'::uuid, 'Tarp', 'Returns test tarp', 'foot')) v(id, category, name, unit) on c.name = v.category;
select set_config('test.bolt', '00000000-0000-4000-c5b3-000000000001', true);
select set_config('test.tarp', '00000000-0000-4000-c5b3-000000000002', true);
select set_config('test.bolt_name', (select concat_ws(' ', name, size) from public.inventory_items where id = current_setting('test.bolt')::uuid), true);
select set_config('test.bolt_unit', (select unit from public.inventory_items where id = current_setting('test.bolt')::uuid), true);
select set_config('test.tarp_name', (select concat_ws(' ', name, size) from public.inventory_items where id = current_setting('test.tarp')::uuid), true);
select set_config('test.tarp_unit', (select unit from public.inventory_items where id = current_setting('test.tarp')::uuid), true);

select set_config('request.jwt.claims', '', true);
insert into public.permission_grants (user_id, module, action)
  select a.user_id, 'inventory', act from public.admin_accounts a join public.roles r on a.role_id = r.id,
    unnest(array['view', 'create', 'edit']::public.app_action[]) act
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 3;

-- Receipt 11: 10 bolts and 4 tarps. Receipt 12: 10 more tarps. Release 21: 6 bolts for JO-1.
select pg_temp.act_as();
insert into storage.objects (bucket_id, name, metadata)
  select 'inventory', pg_temp.photo(n), '{"mimetype":"image/jpeg"}' from unnest(array['01', '02', '03']) n;
select public.inventory_record_receipt('00000000-0000-4000-c1a0-000000000011', (now() at time zone 'Asia/Manila')::date, 'Test Hardware',
  'Sales invoice', 'SI-1', pg_temp.photo('01'), current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', current_setting('test.bolt'), 'quantity', 10, 'total', 100),
    jsonb_build_object('item', current_setting('test.tarp'), 'quantity', 4, 'total', 400)), p_supplier_address => 'Test address');
select public.inventory_record_receipt('00000000-0000-4000-c1a0-000000000012', (now() at time zone 'Asia/Manila')::date, 'Test Hardware',
  'Sales invoice', 'SI-2', pg_temp.photo('02'), current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', current_setting('test.tarp'), 'quantity', 10, 'total', 1000)), p_supplier_address => 'Test address');
select public.inventory_record_issue('00000000-0000-4000-c1a0-000000000021', 'Materials', (now() at time zone 'Asia/Manila')::date,
  current_setting('test.employee')::uuid, 'JO-1', null, jsonb_build_array(pg_temp.line('bolt', 6)));

-- Return to supplier.
select is(pg_temp.give_back('31', '11', jsonb_build_array(pg_temp.line('tarp', 3))), 'Return to supplier'::public.inventory_movement_kind,
  'a return linked to a receipt is a return to supplier');
select is((select balance from public.inventory_balances where item_id = current_setting('test.tarp')::uuid), 11::numeric,
  'a return to supplier lowers the balance');
select is((select reason from public.inventory_movements where id = '00000000-0000-4000-c1a0-000000000031'), 'Torn',
  'the return keeps its reason');
select is(pg_temp.give_back('31', '11', jsonb_build_array(pg_temp.line('tarp', 3))), 'Return to supplier'::public.inventory_movement_kind,
  'saving the same return twice is harmless');
select is((select balance from public.inventory_balances where item_id = current_setting('test.tarp')::uuid), 11::numeric,
  'the second save took nothing');
select throws_ok($$select pg_temp.give_back('32', '11', jsonb_build_array(pg_temp.line('tarp', 2)))$$,
  '23514', format('Only 1 %s of %s can come back on this receipt. Lower the quantity.', current_setting('test.tarp_unit'), current_setting('test.tarp_name')),
  'a return to supplier cannot send back more than its receipt brought in, less earlier returns');
select throws_ok($$select pg_temp.give_back('32', '12', jsonb_build_array(pg_temp.line('bolt', 1)))$$,
  '23514', format('%s isn''t on this receipt.', current_setting('test.bolt_name')),
  'a return to supplier takes only items on its receipt');
select throws_ok($$select pg_temp.give_back('32', '11', jsonb_build_array(pg_temp.line('bolt', 5)))$$,
  '23514', format('%s has an available stock of 4 %s. Lower the quantity.', current_setting('test.bolt_name'), current_setting('test.bolt_unit')),
  'a return to supplier cannot take a balance below 0');
select is((select count(*) from public.inventory_movements where id = '00000000-0000-4000-c1a0-000000000032'), 0::bigint,
  'a refused return saves nothing');

-- Return from job.
select is(pg_temp.give_back('41', '21', jsonb_build_array(pg_temp.line('bolt', 2))), 'Return from job'::public.inventory_movement_kind,
  'a return linked to a release is a return from job');
select is((select balance from public.inventory_balances where item_id = current_setting('test.bolt')::uuid), 6::numeric,
  'a return from job raises the balance');
select throws_ok($$select pg_temp.give_back('42', '21', jsonb_build_array(pg_temp.line('bolt', 5)))$$,
  '23514', format('Only 4 %s of %s can come back on this release. Lower the quantity.', current_setting('test.bolt_unit'), current_setting('test.bolt_name')),
  'a return from job cannot bring back more than its release still has out');
select throws_ok($$select pg_temp.give_back('42', '21', jsonb_build_array(pg_temp.line('tarp', 1)))$$,
  '23514', format('%s isn''t on this release.', current_setting('test.tarp_name')),
  'a return from job takes only items on its release, per item');
select throws_ok($$select pg_temp.give_back('42', '41', jsonb_build_array(pg_temp.line('bolt', 1)))$$,
  '23514', 'Choose the receipt or release the stock came on.', 'a return links only to a receipt or a release');
select throws_ok($$select pg_temp.give_back('42', '21', jsonb_build_array(pg_temp.line('bolt', 1)), (now() at time zone 'Asia/Manila')::date - 1)$$,
  '23514', null, 'a return cannot be dated before its release');

-- A receipt or release can't drop below what already came back.
select throws_ok($$select public.inventory_change_movement('00000000-0000-4000-c1a0-000000000011', (now() at time zone 'Asia/Manila')::date,
  current_setting('test.employee')::uuid, null, 'SI-1', null, jsonb_build_array(jsonb_build_object('id',
    (select id from public.inventory_movement_lines where movement_id = '00000000-0000-4000-c1a0-000000000011' and item_id = current_setting('test.tarp')::uuid),
    'quantity', 2, 'total', 400)),
  (select supplier_id from public.inventory_movements where id = '00000000-0000-4000-c1a0-000000000011'), 'Sales invoice')$$,
  '23514', format('3 %s of %s on this receipt already came back. Enter at least that.', current_setting('test.tarp_unit'), current_setting('test.tarp_name')),
  'a receipt line cannot drop below what went back to the supplier');
select throws_ok($$select public.inventory_change_movement('00000000-0000-4000-c1a0-000000000041', (now() at time zone 'Asia/Manila')::date - 1,
  null, null, null, null, '[]')$$,
  '23514', 'A return can''t be dated before its receipt or release. Choose another date.',
  'a changed date cannot put a return before its release');
reset role;
select throws_ok($$insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by)
  values ('00000000-0000-4000-c1a0-000000000049', 'Return from job', 'Materials', current_date, (select user_id from public.admin_accounts limit 1))$$,
  '23514', null, 'the table refuses a return with no linked movement');

-- Write-off.
select pg_temp.act_as();
select throws_ok($$select pg_temp.write_off('51', 1, 'Rusted', null)$$, '23514', 'Attach a photo of the damaged stock.',
  'a write-off needs a photo');
select throws_ok($$select pg_temp.write_off('51', 1, ' ', pg_temp.photo('03'))$$, '23514', 'Enter the reason, up to 200 characters.',
  'a write-off needs a reason');
select throws_ok($$select pg_temp.write_off('51', 7, 'Rusted', pg_temp.photo('03'))$$,
  '23514', format('%s has an available stock of 6 %s. Lower the quantity.', current_setting('test.bolt_name'), current_setting('test.bolt_unit')),
  'a write-off cannot take a balance below 0');
select lives_ok($$select pg_temp.write_off('51', 1.5, ' Rusted ', pg_temp.photo('03'))$$, 'a write-off with a reason and photo is saved');

-- The stock card shows all three, a return with what its receipt or release shows.
select is((select array_agg(concat_ws(' ', kind, quantity, coalesce(supplier, job_order_number), reason) order by kind)
  from public.inventory_stock_card(current_setting('test.bolt')::uuid) where kind in ('Return from job', 'Write-off')),
  array['Write-off -1.50 Rusted', 'Return from job 2.00 JO-1 Torn'],
  'the stock card shows the return from job with its job order number and the write-off with its reason');
select is((select array_agg(quantity::text || ' ' || supplier || ' ' || proof_number)
  from public.inventory_stock_card(current_setting('test.tarp')::uuid) where kind = 'Return to supplier'), array['-3.00 Test Hardware SI-1'],
  'the stock card shows the return to supplier with its receipt''s supplier and proof');
reset role;

-- View only records nothing.
select set_config('request.jwt.claims', '', true);
delete from public.permission_grants where module = 'inventory' and action = 'create';
select pg_temp.act_as();
select throws_ok($$select pg_temp.give_back('33', '11', jsonb_build_array(pg_temp.line('tarp', 1)))$$,
  '42501', null, 'Inventory View cannot record a return');
reset role;

select * from finish();
rollback;
