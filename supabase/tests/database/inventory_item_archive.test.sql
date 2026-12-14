-- INV-4, REC-1: Inventory Archive archives an item at 0 available stock with no count waiting, restores it,
-- and deletes an item on no movement line and no count. A change-log mention doesn't count.
begin;
select plan(18);

-- 'recorder' is the starter Admin with View and Create; 'archiver' a new account with View, Edit and Archive.
create function pg_temp.act_as(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Manila')::date $$;
create function pg_temp.id(p_n text) returns uuid language sql as $$ select ('00000000-0000-4000-c7a0-0000000000' || p_n)::uuid $$;
create function pg_temp.photo(p_n text) returns text language sql as $$
  select 'movements/' || current_setting('test.recorder') || '/00000000-0000-4000-c7a0-0000000000' || p_n || '.jpg';
$$;
create function pg_temp.archived(p_n text) returns boolean language sql as $$
  select archived_at is not null from public.inventory_items where id = pg_temp.id(p_n);
$$;
create function pg_temp.receive(p_id text, p_item text) returns void language sql as $$
  select public.inventory_record_receipt(pg_temp.id(p_id), pg_temp.today() - 3, 'Archive test supplier', 'Sales invoice', 'SI-' || p_id,
    pg_temp.photo(p_id), current_setting('test.employee')::uuid,
    jsonb_build_array(jsonb_build_object('item', pg_temp.id(p_item), 'quantity', 10, 'total', 100)),
    p_supplier_address => 'Address', p_delivered_by_name => 'Supplier truck');
$$;

insert into public.inventory_items (id, category_id, name, unit)
  select pg_temp.id(v.n), (select id from public.inventory_categories where name = 'Bolts'), v.name, 'piece' from (values
    ('01', 'Archive test stocked'), ('02', 'Archive test waiting'), ('03', 'Archive test cancelled'),
    ('04', 'Archive test unused'), ('05', 'Archive test moved'), ('06', 'Archive test kept'), ('07', 'Archive test archived')
  ) v(n, name);
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
select set_config('test.recorder', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.archiver', 'c7a00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.archiver')::uuid, 'item-archiver@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.archiver')::uuid, 'item-archiver@example.test', 'Archiver', role_id from public.admin_accounts
  where user_id = current_setting('test.recorder')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.recorder')::uuid, 'inventory', 'view'), (current_setting('test.recorder')::uuid, 'inventory', 'create'),
  (current_setting('test.archiver')::uuid, 'inventory', 'view'), (current_setting('test.archiver')::uuid, 'inventory', 'edit'),
  (current_setting('test.archiver')::uuid, 'inventory', 'delete');
insert into storage.objects (bucket_id, name, metadata)
  select 'inventory', pg_temp.photo(n), '{"mimetype":"image/jpeg"}' from unnest(array['11', '12', '13', '14', '15']) n;

-- 01 has 10 in stock. 02: 10 in, 10 out, then a count of 3 waits. 03 is on a cancelled receipt. 05's receipt
-- line moves to 06, so 05 is only in the change log.
select pg_temp.act_as('recorder');
select pg_temp.receive('11', '01');
select pg_temp.receive('12', '02');
select public.inventory_record_issue(pg_temp.id('21'), 'Materials', pg_temp.today() - 2, current_setting('test.employee')::uuid, 'JO-1', null,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('02'), 'quantity', 10)));
select public.inventory_save_count(pg_temp.id('31'), pg_temp.id('02'), 3);
select pg_temp.receive('13', '03');
select pg_temp.receive('14', '05');

select throws_ok($$select public.inventory_archive_item(pg_temp.id('04'))$$, '42501', null, 'without Inventory Archive an item is not archived');
select throws_ok($$select public.inventory_delete_item(pg_temp.id('04'))$$, '42501', null, 'or deleted');
reset role;

-- 03's receipt is cancelled, and 05's line moves to 06.
select set_config('request.jwt.claims', '', true);
select pg_temp.act_as('archiver');
select public.inventory_cancel_movement(pg_temp.id('13'), 'Recorded twice');
select public.inventory_change_movement(m.id, m.moved_on, m.employee_id, m.job_order_number, m.proof_number, null,
  jsonb_build_array(jsonb_build_object('id', l.id, 'quantity', l.quantity, 'total', l.line_total, 'item', pg_temp.id('06'))),
  m.supplier_id, m.proof_kind, m.delivered_by, m.delivered_by_name, m.reason)
  from public.inventory_movements m join public.inventory_movement_lines l on l.movement_id = m.id where m.id = pg_temp.id('14');

select throws_ok($$update public.inventory_items set archived_at = now() where id = pg_temp.id('04')$$,
  '42501', null, 'Inventory Edit no longer archives by setting the date');
select throws_ok($$select public.inventory_archive_item(pg_temp.id('01'))$$, '23514',
  'Archive needs 0 available stock. This item has 10 piece. Release, return or write it off first.', 'archiving needs 0 available stock');
select throws_ok($$select public.inventory_archive_item(pg_temp.id('02'))$$, '23514',
  'This item has a count waiting for approval. Approve or refuse it on Waiting counts first.', 'and no count waiting');
select lives_ok($$select public.inventory_archive_item(pg_temp.id('03'))$$, 'an item at 0 is archived');
select is(pg_temp.archived('03'), true, 'the item is archived');
select throws_ok($$select public.inventory_archive_item(pg_temp.id('03'))$$, '23514', null, 'an archived item is not archived again');
select lives_ok($$select public.inventory_restore_item(pg_temp.id('03'))$$, 'Inventory Archive restores it');
select is(pg_temp.archived('03'), false, 'the item is active again');
select throws_ok($$select public.inventory_restore_item(pg_temp.id('03'))$$, '23514', null, 'an active item is not restored');

select throws_ok($$select public.inventory_delete_item(pg_temp.id('03'))$$, '23514',
  'This item is on a movement or a count, so it can''t be deleted. Archive it instead.', 'an item on a cancelled line is not deleted');
select throws_ok($$select public.inventory_delete_item(pg_temp.id('02'))$$, '23514', null, 'nor an item with a count');
select public.inventory_delete_item(pg_temp.id('04'));
select public.inventory_delete_item(pg_temp.id('05'));
reset role;
select is((select count(*)::int from public.inventory_items where id in (pg_temp.id('04'), pg_temp.id('05'))), 0,
  'an unused item is deleted, a change-log mention allowed');

-- 07: 10 in, 10 released, then archived at 0. Nothing puts stock back on it.
select set_config('request.jwt.claims', '', true);
select pg_temp.act_as('recorder');
select pg_temp.receive('15', '07');
select public.inventory_record_issue(pg_temp.id('22'), 'Materials', pg_temp.today() - 2, current_setting('test.employee')::uuid, 'JO-2', null,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('07'), 'quantity', 10)));
reset role;
select set_config('request.jwt.claims', '', true);
select pg_temp.act_as('archiver');
select public.inventory_archive_item(pg_temp.id('07'));
select throws_ok($$select public.inventory_cancel_movement(pg_temp.id('22'), 'Wrong job')$$, '23514',
  'Archive test archived is archived, so its stock can''t change. Restore it first.', 'cancelling a release puts no stock back on an archived item');
select throws_ok($$select public.inventory_change_movement(m.id, m.moved_on, m.employee_id, m.job_order_number, null, null,
  jsonb_build_array(jsonb_build_object('id', l.id, 'quantity', 4)), p_reason => null)
  from public.inventory_movements m join public.inventory_movement_lines l on l.movement_id = m.id where m.id = pg_temp.id('22')$$,
  '23514', 'Archive test archived is archived, so its stock can''t change. Restore it first.', 'nor does lowering its release quantity');
reset role;
select set_config('request.jwt.claims', '', true);
select pg_temp.act_as('recorder');
select throws_ok($$select public.inventory_record_return(pg_temp.id('23'), pg_temp.id('22'), pg_temp.today(), null, null,
  jsonb_build_array(jsonb_build_object('item', pg_temp.id('07'), 'quantity', 2)))$$, '23514',
  'Archive test archived is archived, so its stock can''t change. Restore it first.', 'nor a return from job');
reset role;

select ok(exists (select from public.role_permissions where role_id = '00000000-0000-4000-a000-000000000016'
  and module = 'inventory' and action = 'delete'), 'the Procurement Head starter role has Inventory Archive');

select * from finish();
rollback;
