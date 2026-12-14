-- INV-15: report lines by date range and by job order number, with returns from job.
begin;
select plan(9);

create function pg_temp.act_as() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select a.user_id from public.admin_accounts a join public.roles r on a.role_id = r.id
      where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1),
    'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;
create function pg_temp.id(p text) returns uuid language sql as $$ select ('00000000-0000-4000-c1b0-0000000000' || p)::uuid $$;
create function pg_temp.line(p_quantity numeric) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('item', current_setting('test.bolt'), 'quantity', p_quantity));
$$;

select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
-- Fresh items, so the local test data's history (INV-17) doesn't change their balances.
insert into public.inventory_items (id, category_id, name, unit)
  select v.id, c.id, v.name, v.unit from public.inventory_categories c
  join (values ('00000000-0000-4000-c5b2-000000000001'::uuid, 'Bolts', 'Reports test bolt', 'piece')) v(id, category, name, unit) on c.name = v.category;
select set_config('test.bolt', '00000000-0000-4000-c5b2-000000000001', true);

-- The starter Admin has no Inventory permissions.
select pg_temp.act_as();
select is((select count(*)::int from public.inventory_report_lines()), 0, 'without Inventory View the reports are empty');
reset role;

select set_config('request.jwt.claims', '', true);
insert into public.permission_grants (user_id, module, action)
  select a.user_id, 'inventory', act from public.admin_accounts a join public.roles r on a.role_id = r.id,
    unnest(array['view', 'create']::public.app_action[]) act
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 2;

-- 20 bolts in on Nov 1. Release 6 for JO-7 on Nov 2; 2 come back on Nov 3. An adjustment on Nov 3.
select pg_temp.act_as();
insert into storage.objects (bucket_id, name, metadata)
  values ('inventory', 'movements/' || auth.uid() || '/00000000-0000-4000-c1b0-000000000001.jpg', '{"mimetype":"image/jpeg"}');
select public.inventory_record_receipt(pg_temp.id('11'), '2026-11-01', 'Test Hardware', 'Sales invoice', 'SI-9',
  'movements/' || auth.uid() || '/00000000-0000-4000-c1b0-000000000001.jpg', current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', current_setting('test.bolt'), 'quantity', 20, 'total', 200)), p_supplier_address => 'Test address');
select public.inventory_record_issue(pg_temp.id('21'), 'Materials', '2026-11-02', current_setting('test.employee')::uuid, 'JO-7', null, pg_temp.line(6));
select public.inventory_record_return(pg_temp.id('31'), pg_temp.id('21'), '2026-11-03', null, null, pg_temp.line(2));
-- Only a count makes an adjustment, so this one is written as trusted code.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, reason)
  select pg_temp.id('41'), 'Adjustment', 'Materials', '2026-11-03', recorded_by, 'Lost' from public.inventory_movements where id = pg_temp.id('11');
insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
  values (gen_random_uuid(), pg_temp.id('41'), current_setting('test.bolt')::uuid, -1);
select pg_temp.act_as();

select is((select array_agg(quantity order by moved_on) from public.inventory_report_lines(p_job_order => ' jo-7 ')),
  array[-6, 2]::numeric[], 'a job order number finds its release and the return from job, in any case');
select is((select employee from public.inventory_report_lines(p_job_order => 'JO-7') where kind = 'Return from job'),
  (select first_name || ' ' || last_name from public.employees where id = current_setting('test.employee')::uuid),
  'a return from job shows its release''s employee');
select is((select count(*)::int from public.inventory_report_lines(p_job_order => 'JO-8')), 0, 'another job order number finds nothing');
select is((select array_agg(kind::text order by kind) from public.inventory_report_lines('2026-11-03', '2026-11-03')
  where item_id = current_setting('test.bolt')::uuid),
  array['Adjustment', 'Return from job'], 'dates narrow the lines');
select is((select reason from public.inventory_report_lines('2026-11-03', '2026-11-03') where kind = 'Adjustment'), 'Lost',
  'an adjustment keeps its reason');
select isnt((select recorded_by from public.inventory_report_lines('2026-11-03', '2026-11-03') where kind = 'Adjustment'), null,
  'each line names who recorded it');
select is((select supplier || ' ' || proof_number || ' ' || coalesce(size, '-') from public.inventory_report_lines('2026-11-01', '2026-11-01')
  where item_id = current_setting('test.bolt')::uuid), 'Test Hardware SI-9 -', 'a receipt line carries its supplier, proof number and size');
select is((select supplier || ' ' || proof_number from public.inventory_report_lines(p_job_order => 'JO-7') where kind = 'Release'),
  null, 'a release has no supplier or proof');

select * from finish();
rollback;
