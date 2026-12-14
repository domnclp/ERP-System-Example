-- INV-6: releases, the job order rule and the balance rule.
begin;
select plan(19);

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
create function pg_temp.issue(p_id text, p_stockroom text, p_job text, p_photo text, p_lines jsonb) returns void language sql as $$
  select public.inventory_record_issue(p_id::uuid, p_stockroom::public.inventory_stockroom, (now() at time zone 'Asia/Manila')::date,
    current_setting('test.employee')::uuid, p_job, case when p_photo is null then null else 'movements/' || auth.uid() || '/' || p_photo end, p_lines);
$$;
create function pg_temp.line(p_item text, p_quantity numeric) returns jsonb language sql as $$
  select jsonb_build_object('item', current_setting('test.' || p_item), 'quantity', p_quantity);
$$;

select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
-- Fresh items, so the local test data's history (INV-17) doesn't change their balances.
insert into public.inventory_items (id, category_id, name, unit)
  select v.id, c.id, v.name, v.unit from public.inventory_categories c
  join (values ('00000000-0000-4000-c5b0-000000000001'::uuid, 'Bolts', 'Issues test bolt', 'piece'),
    ('00000000-0000-4000-c5b0-000000000002'::uuid, 'Tarp', 'Issues test tarp', 'foot'),
    ('00000000-0000-4000-c5b0-000000000003'::uuid, 'Office Supplies', 'Issues test office', 'ream')) v(id, category, name, unit) on c.name = v.category;
select set_config('test.bolt', '00000000-0000-4000-c5b0-000000000001', true);
select set_config('test.tarp', '00000000-0000-4000-c5b0-000000000002', true);
select set_config('test.office', '00000000-0000-4000-c5b0-000000000003', true);
select set_config('test.bolt_name', (select concat_ws(' ', name, size) from public.inventory_items where id = current_setting('test.bolt')::uuid), true);
select set_config('test.bolt_unit', (select unit from public.inventory_items where id = current_setting('test.bolt')::uuid), true);

-- The starter Admin has no Inventory permissions.
select pg_temp.act_as();
select throws_ok($$select pg_temp.issue('00000000-0000-4000-c1a0-000000000021', 'Office', null, null, jsonb_build_array(pg_temp.line('office', 1)))$$,
  '42501', null, 'without Inventory Create a release cannot be recorded');
reset role;

select set_config('request.jwt.claims', '', true);
insert into public.permission_grants (user_id, module, action)
  select a.user_id, 'inventory', act from public.admin_accounts a join public.roles r on a.role_id = r.id,
    unnest(array['view', 'create']::public.app_action[]) act
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 2;

-- Stock to release from: 10 bolts, 4 tarps, 5 office items.
select pg_temp.act_as();
insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-c1a0-000000000001.jpg', '{"mimetype":"image/jpeg"}'),
  ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-c1a0-000000000002.jpg', '{"mimetype":"image/jpeg"}');
select public.inventory_record_receipt('00000000-0000-4000-c1a0-000000000011', (now() at time zone 'Asia/Manila')::date, 'Test Hardware',
  'Sales invoice', 'SI-1', 'movements/' || auth.uid() || '/00000000-0000-4000-c1a0-000000000001.jpg', current_setting('test.employee')::uuid,
  jsonb_build_array(
    jsonb_build_object('item', current_setting('test.bolt'), 'quantity', 10, 'total', 100),
    jsonb_build_object('item', current_setting('test.tarp'), 'quantity', 4, 'total', 400),
    jsonb_build_object('item', current_setting('test.office'), 'quantity', 5, 'total', 50)), p_supplier_address => 'Test address');

-- The job order rule.
select throws_ok($$select pg_temp.issue('00000000-0000-4000-c1a0-000000000021', 'Materials', ' ', null, jsonb_build_array(pg_temp.line('bolt', 1)))$$,
  '23514', 'Enter the job order number.', 'a Materials release needs a job order number');
select lives_ok($$select pg_temp.issue('00000000-0000-4000-c1a0-000000000022', 'Office', 'JO-9', null, jsonb_build_array(pg_temp.line('office', 2)))$$,
  'an Office release needs no job order number or photo');
select is((select job_order_number from public.inventory_movements where id = '00000000-0000-4000-c1a0-000000000022'), null,
  'an Office release keeps no job order number');
select throws_ok($$select pg_temp.issue('00000000-0000-4000-c1a0-000000000023', 'Office', null, null, jsonb_build_array(pg_temp.line('bolt', 1)))$$,
  '23514', 'Every item on a release must be in its stockroom.', 'a release takes items from one stockroom');
reset role;
select throws_ok($$insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, employee_id)
  values ('00000000-0000-4000-c1a0-000000000029', 'Release', 'Materials', current_date,
    (select user_id from public.admin_accounts limit 1), current_setting('test.employee')::uuid)$$,
  '23514', null, 'the table refuses a Materials release without a job order number');

-- The balance rule, all or nothing.
select pg_temp.act_as();
select throws_ok($$select pg_temp.issue('00000000-0000-4000-c1a0-000000000024', 'Materials', 'JO-1', null,
  jsonb_build_array(pg_temp.line('tarp', 1), pg_temp.line('bolt', 6), pg_temp.line('bolt', 5)))$$,
  '23514', format('%s has an available stock of 4 %s. Lower the quantity.', current_setting('test.bolt_name'), current_setting('test.bolt_unit')),
  'a release past the balance is refused, naming the item and what is left');
select is((select count(*) from public.inventory_movements where id = '00000000-0000-4000-c1a0-000000000024'), 0::bigint,
  'the refused release saved nothing');
select is((select balance from public.inventory_balances where item_id = current_setting('test.tarp')::uuid), 4::numeric,
  'the refused release left every balance');
select lives_ok($$select pg_temp.issue('00000000-0000-4000-c1a0-000000000024', 'Materials', ' JO-1 ', '00000000-0000-4000-c1a0-000000000002.jpg',
  jsonb_build_array(pg_temp.line('tarp', 1.5), pg_temp.line('bolt', 10)))$$,
  'a release can take the whole balance');
select is((select balance from public.inventory_balances where item_id = current_setting('test.bolt')::uuid), 0::numeric,
  'the release lowers the balance');
select lives_ok($$select pg_temp.issue('00000000-0000-4000-c1a0-000000000024', 'Materials', 'JO-1', null, jsonb_build_array(pg_temp.line('tarp', 1)))$$,
  'saving the same release twice is harmless');
select is((select balance from public.inventory_balances where item_id = current_setting('test.tarp')::uuid), 2.5::numeric,
  'the second save took nothing');
select throws_ok($$select pg_temp.issue('00000000-0000-4000-c1a0-000000000025', 'Materials', 'JO-2', null, jsonb_build_array(pg_temp.line('bolt', 0.01)))$$,
  '23514', null, 'an item with no stock cannot be released');
select throws_ok($$select public.inventory_record_issue('00000000-0000-4000-c1a0-000000000027', 'Office',
  (now() at time zone 'Asia/Manila')::date - 1, current_setting('test.employee')::uuid, null, null, jsonb_build_array(pg_temp.line('office', 1)))$$,
  '23514', (select format('%s has only 0 %s on %s. Lower the quantity or change the date.', concat_ws(' ', name, size), unit,
    to_char((now() at time zone 'Asia/Manila')::date - 1, 'Mon FMDD, YYYY')) from public.inventory_items where id = current_setting('test.office')::uuid),
  'a release dated before the stock arrived is refused');
reset role;
select throws_ok($$insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
  values (gen_random_uuid(), '00000000-0000-4000-c1a0-000000000024', current_setting('test.bolt')::uuid, 1)$$,
  '23514', null, 'the guard trigger refuses a line past the balance from any writer');

-- The stock card shows the release, who took it and the job order number.
select pg_temp.act_as();
select is((select array_agg(quantity::text || ' ' || job_order_number || ' ' || (employee is not null)::text || ' ' || (photo_path is not null)::text)
  from public.inventory_stock_card(current_setting('test.bolt')::uuid) where kind = 'Release'), array['-10.00 JO-1 true true'],
  'the stock card shows the release with its employee, job order number and photo');
reset role;

-- View only records nothing.
select set_config('request.jwt.claims', '', true);
delete from public.permission_grants where module = 'inventory' and action = 'create';
select pg_temp.act_as();
select throws_ok($$select pg_temp.issue('00000000-0000-4000-c1a0-000000000026', 'Materials', 'JO-3', null, jsonb_build_array(pg_temp.line('tarp', 1)))$$,
  '42501', null, 'Inventory View cannot record a release');
select throws_ok($$delete from public.inventory_movements$$, '42501', null, 'movements cannot be deleted');
reset role;

select * from finish();
rollback;
