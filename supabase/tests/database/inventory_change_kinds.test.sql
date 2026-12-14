-- INV-9: changing a release, return or write-off, its rules and the count lock per field.
begin;
select plan(31);

-- 'recorder' is the starter Admin with View and Create; 'editor' a new account with View and Edit.
create function pg_temp.act_as(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Manila')::date $$;
create function pg_temp.photo(p_who text, p_n text) returns text language sql as $$
  select 'movements/' || current_setting('test.' || p_who) || '/00000000-0000-4000-c4a0-0000000000' || p_n || '.jpg';
$$;
-- Changes movement p_id, which has one line. p_employee names a test setting.
create function pg_temp.change(p_id text, p_date date, p_quantity numeric, p_employee text default null, p_job text default null,
  p_photo text default null, p_reason text default null) returns void language sql as $$
  select public.inventory_change_movement(('00000000-0000-4000-c4a0-0000000000' || p_id)::uuid, p_date,
    nullif(current_setting('test.' || p_employee, true), '')::uuid, p_job, null, p_photo,
    jsonb_build_array(jsonb_build_object('quantity', p_quantity, 'id',
      (select id from public.inventory_movement_lines where movement_id = ('00000000-0000-4000-c4a0-0000000000' || p_id)::uuid))),
    p_reason => p_reason);
$$;
create function pg_temp.movement(p_id text) returns text language sql as $$
  select row(m.moved_on, m.employee_id, m.job_order_number, m.reason, m.photo_path, l.quantity)::text
  from public.inventory_movements m join public.inventory_movement_lines l on l.movement_id = m.id
  where m.id = ('00000000-0000-4000-c4a0-0000000000' || p_id)::uuid;
$$;

insert into public.inventory_items (id, category_id, name, unit)
  select '00000000-0000-4000-c4a0-000000000001', id, 'Kinds test bolt', 'piece' from public.inventory_categories where name = 'Bolts';
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
select set_config('test.employee2', (select id::text from public.employees where archived_at is null and status = 'active' order by id offset 1 limit 1), true);
select set_config('test.recorder', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.editor', 'c4a00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.editor')::uuid, 'kinds-editor@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.editor')::uuid, 'kinds-editor@example.test', 'Editor', role_id from public.admin_accounts
  where user_id = current_setting('test.recorder')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.recorder')::uuid, 'inventory', 'view'), (current_setting('test.recorder')::uuid, 'inventory', 'create'),
  (current_setting('test.editor')::uuid, 'inventory', 'view'), (current_setting('test.editor')::uuid, 'inventory', 'edit');
insert into storage.objects (bucket_id, name, metadata)
  select 'inventory', pg_temp.photo(who, n), '{"mimetype":"image/jpeg"}'
  from (values ('recorder', '01'), ('recorder', '09'), ('editor', '02'), ('editor', '03'), ('editor', '04'), ('editor', '05')) p(who, n);

-- 100 bolts in 5 days ago, 40 released 3 days ago for JO-1, 10 back from the job 2 days ago, 5 written off yesterday.
select pg_temp.act_as('recorder');
select public.inventory_record_receipt('00000000-0000-4000-c4a0-000000000011', pg_temp.today() - 5, 'Kinds test supplier', 'Sales invoice', 'SI-K1',
  pg_temp.photo('recorder', '09'), current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', '00000000-0000-4000-c4a0-000000000001', 'quantity', 100, 'total', 1000)),
  p_supplier_address => 'Address', p_delivered_by_name => 'Supplier truck');
select public.inventory_record_issue('00000000-0000-4000-c4a0-000000000021', 'Materials', pg_temp.today() - 3,
  current_setting('test.employee')::uuid, 'JO-1', null, jsonb_build_array(jsonb_build_object('item', '00000000-0000-4000-c4a0-000000000001', 'quantity', 40)));
select public.inventory_record_return('00000000-0000-4000-c4a0-000000000031', '00000000-0000-4000-c4a0-000000000021', pg_temp.today() - 2, 'Left over', null,
  jsonb_build_array(jsonb_build_object('item', '00000000-0000-4000-c4a0-000000000001', 'quantity', 10)));
select public.inventory_record_write_off('00000000-0000-4000-c4a0-000000000041', '00000000-0000-4000-c4a0-000000000001', pg_temp.today() - 1, 5,
  'Cracked', pg_temp.photo('recorder', '01'));
select throws_ok($$select pg_temp.change('21', pg_temp.today() - 3, 40, 'employee', 'JO-9')$$, '42501', null,
  'without Inventory Edit a release cannot be changed');
reset role;

select pg_temp.act_as('editor');
-- A release: date, taken by, job order, signed slip and quantity.
select lives_ok($$select pg_temp.change('21', pg_temp.today() - 4, 50, 'employee2', ' JO-2 ', pg_temp.photo('editor', '02'))$$,
  'Inventory Edit changes every field of a release');
select is(pg_temp.movement('21'), row(pg_temp.today() - 4, current_setting('test.employee2')::uuid, 'JO-2', null::text,
  pg_temp.photo('editor', '02'), 50.00)::text, 'the date, taken by, job order, signed slip and quantity are saved');
select is((select array_agg(k order by k) from public.inventory_changes c, jsonb_object_keys(c.old) k
  where c.movement_id = '00000000-0000-4000-c4a0-000000000021' and c.line_id is null),
  array['employee_id', 'job_order_number', 'moved_on', 'photo_path'], 'the log keeps the old value of each changed field');
select throws_ok($$select pg_temp.change('21', pg_temp.today() - 4, 50, 'nobody', 'JO-2')$$, '23514', 'Choose an active employee.',
  'a release keeps who took it');
select throws_ok($$select pg_temp.change('21', pg_temp.today() - 4, 50, 'employee2', ' ')$$, '23514', 'Enter the job order number.',
  'a Materials release keeps its job order number');
select throws_ok($$select pg_temp.change('21', pg_temp.today() + 1, 50, 'employee2', 'JO-2')$$, '23514', 'Enter a date on or before today.',
  'a date after today is refused');
select throws_like($$select pg_temp.change('21', pg_temp.today() - 4, 200, 'employee2', 'JO-2')$$, 'Kinds test bolt has %Lower the quantity%',
  'a release cannot take more than the available stock');
select throws_ok($$select pg_temp.change('21', pg_temp.today() - 4, 5, 'employee2', 'JO-2')$$, '23514',
  '10 piece of Kinds test bolt on this release already came back. Enter at least that.',
  'a release cannot go below what came back from the job (INV-7)');

-- A return: date, reason, photo and quantity.
select lives_ok($$select pg_temp.change('31', pg_temp.today() - 1, 12, p_photo => pg_temp.photo('editor', '03'), p_reason => ' Not needed ')$$,
  'Inventory Edit changes every field of a return');
select is(pg_temp.movement('31'), row(pg_temp.today() - 1, null::uuid, null::text, 'Not needed', pg_temp.photo('editor', '03'), 12.00)::text,
  'the date, reason, photo and quantity are saved');
select lives_ok($$select pg_temp.change('31', pg_temp.today() - 1, 12, p_reason => ' ')$$, 'a return''s reason can be cleared');
select is((select reason from public.inventory_movements where id = '00000000-0000-4000-c4a0-000000000031'), null, 'and is saved blank');
select throws_ok($$select pg_temp.change('31', pg_temp.today() - 5, 12)$$, '23514',
  'A return can''t be dated before its receipt or release. Choose another date.', 'a return stays on or after its release''s date');
select throws_ok($$select pg_temp.change('31', pg_temp.today() - 1, 60)$$, '23514',
  'Only 50 piece of Kinds test bolt can come back on this release. Lower the quantity.', 'a return cannot take back more than went out');
select throws_ok($$select pg_temp.change('31', pg_temp.today() - 1, 12, p_reason => repeat('x', 201))$$, '23514',
  'Keep the reason under 200 characters.', 'a reason is up to 200 characters');

-- A write-off: date, reason, photo and quantity. It keeps a reason and a photo.
select lives_ok($$select pg_temp.change('41', pg_temp.today(), 6, p_photo => pg_temp.photo('editor', '04'), p_reason => 'Dropped')$$,
  'Inventory Edit changes every field of a write-off');
select is(pg_temp.movement('41'), row(pg_temp.today(), null::uuid, null::text, 'Dropped', pg_temp.photo('editor', '04'), 6.00)::text,
  'the date, reason, photo and quantity are saved');
select throws_ok($$select pg_temp.change('41', pg_temp.today(), 6, p_reason => ' ')$$, '23514', 'Enter the reason, up to 200 characters.',
  'a write-off keeps a reason');
select throws_ok($$select pg_temp.change('41', pg_temp.today(), 6, p_reason => 'Dropped', p_photo => pg_temp.photo('recorder', '01'))$$, '23514',
  'The photo could not be verified. Choose the file again.', 'a new photo must be one the editor uploaded');
reset role;

-- A count after them locks their dates and quantities. now() is fixed in a transaction, so the count is moved an hour later.
select pg_temp.act_as('recorder');
select public.inventory_save_count('00000000-0000-4000-c4a0-000000000051', '00000000-0000-4000-c4a0-000000000001',
  (select balance from public.inventory_balances where item_id = '00000000-0000-4000-c4a0-000000000001'));
reset role;
select set_config('request.jwt.claims', '', true);
update public.inventory_counts set counted_at = counted_at + interval '1 hour' where id = '00000000-0000-4000-c4a0-000000000051';

select pg_temp.act_as('editor');
select lives_ok($$select pg_temp.change('21', pg_temp.today() - 4, 50, 'employee', 'JO-3', pg_temp.photo('editor', '05'))$$,
  'after a count, a release''s taken by, job order and signed slip still change');
select is(pg_temp.movement('21'), row(pg_temp.today() - 4, current_setting('test.employee')::uuid, 'JO-3', null::text,
  pg_temp.photo('editor', '05'), 50.00)::text, 'and are saved');
select lives_ok($$select pg_temp.change('31', pg_temp.today() - 1, 12, p_reason => 'Wrong size')$$, 'a return''s reason still changes');
select lives_ok($$select pg_temp.change('41', pg_temp.today(), 6, p_reason => 'Rusted')$$, 'a write-off''s reason still changes');
select is(pg_temp.movement('41'), row(pg_temp.today(), null::uuid, null::text, 'Rusted', pg_temp.photo('editor', '04'), 6.00)::text,
  'and its photo stays');
select throws_like($$select pg_temp.change('21', pg_temp.today() - 3, 50, 'employee', 'JO-3')$$,
  'This movement is locked: Kinds test bolt was counted on %', 'a release''s date is locked');
select throws_like($$select pg_temp.change('21', pg_temp.today() - 4, 51, 'employee', 'JO-3')$$,
  'This movement is locked: Kinds test bolt was counted on %', 'and its quantity');
select throws_like($$select pg_temp.change('31', pg_temp.today() - 2, 12, p_reason => 'Wrong size')$$,
  'This movement is locked: Kinds test bolt was counted on %', 'a return''s date is locked');
select throws_like($$select pg_temp.change('31', pg_temp.today() - 1, 11, p_reason => 'Wrong size')$$,
  'This movement is locked: Kinds test bolt was counted on %', 'and its quantity');
select throws_like($$select pg_temp.change('41', pg_temp.today() - 1, 6, p_reason => 'Rusted')$$,
  'This movement is locked: Kinds test bolt was counted on %', 'a write-off''s date is locked');
select throws_like($$select pg_temp.change('41', pg_temp.today(), 7, p_reason => 'Rusted')$$,
  'This movement is locked: Kinds test bolt was counted on %', 'and its quantity');
reset role;

select * from finish();
rollback;
