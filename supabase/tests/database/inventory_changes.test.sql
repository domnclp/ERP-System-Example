-- INV-9: changing a receipt or release, the count lock and the change log.
begin;
select plan(35);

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
  select 'movements/' || current_setting('test.' || p_who) || '/00000000-0000-4000-c3a0-0000000000' || p_n || '.jpg';
$$;
-- Changes receipt 11 to these values; each one left out keeps what the receipt was recorded with.
create function pg_temp.change_receipt(
  p_date date default null, p_supplier text default 'a', p_kind text default 'Sales invoice', p_number text default 'SI-1',
  p_photo text default null, p_employee text default 'employee', p_delivered text default null, p_delivered_name text default 'Supplier truck',
  p_quantity numeric default 100, p_total numeric default 1000
) returns void language sql as $$
  select public.inventory_change_movement('00000000-0000-4000-c3a0-000000000011', coalesce(p_date, pg_temp.today()),
    nullif(current_setting('test.' || p_employee, true), '')::uuid, null, p_number, p_photo,
    jsonb_build_array(jsonb_build_object('id', current_setting('test.line'), 'quantity', p_quantity, 'total', p_total)),
    nullif(current_setting('test.supplier_' || p_supplier, true), '')::uuid, p_kind::public.inventory_proof_kind,
    nullif(current_setting('test.' || coalesce(p_delivered, 'nobody'), true), '')::uuid, p_delivered_name);
$$;
create function pg_temp.change_release(p_job text, p_quantity numeric) returns void language sql as $$
  select public.inventory_change_movement('00000000-0000-4000-c3a0-000000000021', pg_temp.today(), current_setting('test.employee')::uuid,
    p_job, null, null, jsonb_build_array(jsonb_build_object('id', current_setting('test.release_line'), 'quantity', p_quantity)));
$$;
create function pg_temp.receipt() returns text language sql as $$
  select row(m.moved_on, s.name, m.proof_kind, m.proof_number, m.photo_path, m.employee_id, m.delivered_by, m.delivered_by_name, l.quantity, l.line_total)::text
  from public.inventory_movements m join public.inventory_suppliers s on s.id = m.supplier_id
  join public.inventory_movement_lines l on l.movement_id = m.id
  where m.id = '00000000-0000-4000-c3a0-000000000011';
$$;

insert into public.inventory_items (id, category_id, name, unit)
  select '00000000-0000-4000-c3a0-000000000001', id, 'Change test bolt', 'piece' from public.inventory_categories where name = 'Bolts';
insert into public.inventory_suppliers (id, name, address, archived_at) values
  ('00000000-0000-4000-c3a0-0000000000a1', 'Change test A', 'Address A', null),
  ('00000000-0000-4000-c3a0-0000000000a2', 'Change test B', 'Address B', null),
  ('00000000-0000-4000-c3a0-0000000000a3', 'Change test C', 'Address C', now());
select set_config('test.supplier_a', '00000000-0000-4000-c3a0-0000000000a1', true);
select set_config('test.supplier_b', '00000000-0000-4000-c3a0-0000000000a2', true);
select set_config('test.supplier_c', '00000000-0000-4000-c3a0-0000000000a3', true);
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
select set_config('test.employee2', (select id::text from public.employees where archived_at is null and status = 'active' order by id offset 1 limit 1), true);
select set_config('test.recorder', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.editor', 'c3a00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.editor')::uuid, 'editor@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.editor')::uuid, 'editor@example.test', 'Editor', role_id from public.admin_accounts
  where user_id = current_setting('test.recorder')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.recorder')::uuid, 'inventory', 'view'), (current_setting('test.recorder')::uuid, 'inventory', 'create'),
  (current_setting('test.editor')::uuid, 'inventory', 'view'), (current_setting('test.editor')::uuid, 'inventory', 'edit');
insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', pg_temp.photo('recorder', '01'), '{"mimetype":"image/jpeg"}'),
  ('inventory', pg_temp.photo('recorder', '03'), '{"mimetype":"image/jpeg"}'),
  ('inventory', pg_temp.photo('editor', '02'), '{"mimetype":"image/jpeg"}');

select hasnt_function('public', 'inventory_record_adjustment', 'the manual adjustment is gone: only counts make adjustments');

-- Receipt 11: 100 bolts for 1,000 from supplier A, by an outside delivery. Receipt 12: 5 more.
select pg_temp.act_as('recorder');
select public.inventory_record_receipt('00000000-0000-4000-c3a0-000000000011', pg_temp.today(), 'Change test A', 'Sales invoice', 'SI-1',
  pg_temp.photo('recorder', '01'), current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', '00000000-0000-4000-c3a0-000000000001', 'quantity', 100, 'total', 1000)),
  p_delivered_by_name => 'Supplier truck');
select public.inventory_record_receipt('00000000-0000-4000-c3a0-000000000012', pg_temp.today(), 'Change test A', 'Sales invoice', 'SI-2',
  pg_temp.photo('recorder', '03'), current_setting('test.employee')::uuid,
  jsonb_build_array(jsonb_build_object('item', '00000000-0000-4000-c3a0-000000000001', 'quantity', 5, 'total', 50)));
select set_config('test.line', (select id::text from public.inventory_movement_lines where movement_id = '00000000-0000-4000-c3a0-000000000011'), true);
select throws_ok($$select pg_temp.change_receipt(p_total => 1200)$$, '42501', null, 'without Inventory Edit a receipt cannot be changed');
reset role;

-- Inventory Edit changes every field of the receipt at once.
select pg_temp.act_as('editor');
select lives_ok($$select pg_temp.change_receipt(p_date => pg_temp.today() - 1, p_supplier => 'b', p_kind => 'Official receipt', p_number => ' OR-7 ',
  p_photo => pg_temp.photo('editor', '02'), p_employee => 'employee2', p_delivered => 'employee', p_delivered_name => null,
  p_quantity => 120, p_total => 1500)$$, 'Inventory Edit changes every field of a receipt');
select is(pg_temp.receipt(), row(pg_temp.today() - 1, 'Change test B', 'Official receipt'::public.inventory_proof_kind, 'OR-7',
  pg_temp.photo('editor', '02'), current_setting('test.employee2')::uuid, current_setting('test.employee')::uuid, null::text, 120.00, 1500.00)::text,
  'the date, supplier, proof, photo, received by, delivered by, quantity and price are saved');
select is((select array_agg(k order by k) from public.inventory_changes c, jsonb_object_keys(c.old) k
  where c.movement_id = '00000000-0000-4000-c3a0-000000000011' and c.line_id is null),
  array['delivered_by', 'delivered_by_name', 'employee_id', 'moved_on', 'photo_path', 'proof_kind', 'proof_number', 'supplier_id'],
  'the log keeps the old value of each changed field');
select is((select old from public.inventory_changes where line_id = current_setting('test.line')::uuid),
  '{"quantity": 100.00, "line_total": 1000.00}'::jsonb, 'and of each changed line');
select is((select changed_by::text from public.inventory_changes where line_id = current_setting('test.line')::uuid), current_setting('test.editor'),
  'with who changed it');
select throws_ok($$update public.inventory_changes set old = '{}'$$, '42501', null, 'the change log cannot be edited');

-- Saving the same values logs nothing.
select lives_ok($$select pg_temp.change_receipt(p_date => pg_temp.today() - 1, p_supplier => 'b', p_kind => 'Official receipt', p_number => 'OR-7',
  p_employee => 'employee2', p_delivered => 'employee', p_delivered_name => null, p_quantity => 120, p_total => 1500)$$,
  'saving an unchanged receipt is allowed');
select is((select count(*)::int from public.inventory_changes where movement_id = '00000000-0000-4000-c3a0-000000000011'), 2,
  'and logs nothing');

-- The same rules as Receive Items.
select throws_ok($$select pg_temp.change_receipt(p_supplier => 'c')$$, '23514', 'Choose an active supplier.', 'an archived supplier is refused');
select throws_ok($$select pg_temp.change_receipt(p_supplier => 'none')$$, '23514', 'Choose an active supplier.', 'a receipt keeps a supplier');
select throws_ok($$select pg_temp.change_receipt(p_kind => null)$$, '23514', 'Choose the proof of purchase.', 'a receipt keeps its proof kind');
select throws_ok($$select pg_temp.change_receipt(p_number => ' ')$$, '23514', 'Enter the proof of purchase number.', 'a receipt keeps its proof number');
select throws_ok($$select pg_temp.change_receipt(p_photo => pg_temp.photo('recorder', '09'))$$, '23514',
  'The photo could not be verified. Choose the file again.', 'a new photo must be one the editor uploaded');
select throws_ok($$select pg_temp.change_receipt(p_employee => 'nobody')$$, '23514', 'Choose an active employee.', 'a receipt keeps who received it');
select throws_ok($$select pg_temp.change_receipt(p_delivered => 'employee', p_delivered_name => 'Lalamove')$$, '23514',
  'Choose our rider or enter the outside delivery, not both.', 'delivered by is a rider or an outside delivery, never both');
select throws_ok($$select pg_temp.change_receipt(p_delivered_name => repeat('x', 121))$$, '23514',
  'Keep the delivery name under 120 characters.', 'an outside delivery name is up to 120 characters');
select throws_ok($$select pg_temp.change_receipt(p_date => pg_temp.today() + 1)$$, '23514', 'Enter a date on or before today.',
  'a date after today is refused');
select throws_ok($$select pg_temp.change_receipt(p_quantity => 0)$$, '23514', 'Enter every quantity above 0, with up to 2 decimals.',
  'a quantity of 0 is refused');
select throws_ok($$select pg_temp.change_receipt(p_quantity => 1.234)$$, '23514', 'Enter every quantity above 0, with up to 2 decimals.',
  'a quantity with 3 decimals is refused');
select throws_ok($$select pg_temp.change_receipt(p_total => -1)$$, '23514', 'Enter a line total of 0 or more for every line.',
  'a line total below 0 is refused');
reset role;

-- 2 go back to supplier B and 105 are released for JO-1, leaving 18.
select pg_temp.act_as('recorder');
select public.inventory_record_return('00000000-0000-4000-c3a0-000000000031', '00000000-0000-4000-c3a0-000000000011', pg_temp.today(), 'Bent', null,
  jsonb_build_array(jsonb_build_object('item', '00000000-0000-4000-c3a0-000000000001', 'quantity', 2)));
reset role;
select pg_temp.act_as('editor');
select throws_ok($$select pg_temp.change_receipt(p_quantity => 1)$$, '23514',
  '2 piece of Change test bolt on this receipt already came back. Enter at least that.', 'a quantity cannot go below what came back (INV-7)');
reset role;
select pg_temp.act_as('recorder');
select public.inventory_record_issue('00000000-0000-4000-c3a0-000000000021', 'Materials', pg_temp.today(),
  current_setting('test.employee')::uuid, 'JO-1', null, jsonb_build_array(jsonb_build_object('item', '00000000-0000-4000-c3a0-000000000001', 'quantity', 105)));
select set_config('test.release_line', (select id::text from public.inventory_movement_lines where movement_id = '00000000-0000-4000-c3a0-000000000021'), true);
reset role;

select pg_temp.act_as('editor');
select throws_ok($$select pg_temp.change_receipt(p_date => pg_temp.today() - 1, p_supplier => 'b', p_kind => 'Official receipt', p_number => 'OR-7',
  p_employee => 'employee2', p_delivered => 'employee', p_delivered_name => null, p_quantity => 101, p_total => 1500)$$, '23514',
  'This leaves Change test bolt below 0. Enter at least 102 piece.', 'a change cannot leave a balance below 0');
select lives_ok($$select pg_temp.change_release('JO-2', 95)$$, 'Inventory Edit changes a release before a count');
select throws_ok($$select pg_temp.change_release(' ', 95)$$, '23514', 'Enter the job order number.', 'a Materials release keeps its job order number');
reset role;

-- The stock card reads each change with its old and new values and names.
select pg_temp.act_as('recorder');
select is((select count(*)::int from public.inventory_stock_card_changes('00000000-0000-4000-c3a0-000000000001')), 4,
  'the stock card lists the receipt''s and the release''s changes');
select is((select array[old ->> 'supplier_id', new ->> 'supplier_id', old ->> 'employee_id', changed_by]
  from public.inventory_stock_card_changes('00000000-0000-4000-c3a0-000000000001')
  where movement_id = '00000000-0000-4000-c3a0-000000000011' and line_id is null),
  array['Change test A', 'Change test B',
    (select first_name || ' ' || last_name from public.employees where id = current_setting('test.employee')::uuid), 'Editor'],
  'with names in place of ids, and who changed it');
select is((select new from public.inventory_stock_card_changes('00000000-0000-4000-c3a0-000000000001') where line_id = current_setting('test.line')::uuid),
  '{"quantity": 120.00, "line_total": 1500.00}'::jsonb, 'a line''s new values');
select is((select array_agg(coalesce(item, 'none') order by line_id nulls first) from public.inventory_stock_card_changes('00000000-0000-4000-c3a0-000000000001')
  where movement_id = '00000000-0000-4000-c3a0-000000000011'), array['none', 'Change test bolt'],
  'a line''s change names its item; the receipt''s own change names none');
reset role;

-- A count saved after the receipt locks its date and quantity. now() is fixed in a
-- transaction, so the count is moved an hour later. 27.9 against 28 is within 2%, so it applies.
select pg_temp.act_as('recorder');
select public.inventory_save_count('00000000-0000-4000-c3a0-000000000041', '00000000-0000-4000-c3a0-000000000001', 27.9);
reset role;
select set_config('request.jwt.claims', '', true);
update public.inventory_counts set counted_at = counted_at + interval '1 hour' where id = '00000000-0000-4000-c3a0-000000000041';
select pg_temp.act_as('editor');
select lives_ok($$select pg_temp.change_receipt(p_date => pg_temp.today() - 1, p_supplier => 'a', p_kind => 'Official receipt', p_number => 'OR-8',
  p_employee => 'employee', p_delivered => null, p_delivered_name => 'Lalamove', p_quantity => 120, p_total => 1800)$$,
  'after a count, the price, supplier, proof, received by and delivered by still change');
select is(pg_temp.receipt(), row(pg_temp.today() - 1, 'Change test A', 'Official receipt'::public.inventory_proof_kind, 'OR-8',
  pg_temp.photo('editor', '02'), current_setting('test.employee')::uuid, null::uuid, 'Lalamove', 120.00, 1800.00)::text,
  'and are saved');
select throws_like($$select pg_temp.change_receipt(p_date => pg_temp.today() - 1, p_supplier => 'a', p_kind => 'Official receipt', p_number => 'OR-8',
  p_delivered_name => 'Lalamove', p_quantity => 121, p_total => 1800)$$,
  'This movement is locked: Change test bolt was counted on %. A count fixes a wrong quantity.', 'after a count the quantity is locked');
select throws_like($$select pg_temp.change_receipt(p_date => pg_temp.today() - 2, p_supplier => 'a', p_kind => 'Official receipt', p_number => 'OR-8',
  p_delivered_name => 'Lalamove', p_quantity => 120, p_total => 1800)$$,
  'This movement is locked: Change test bolt was counted on %. A count fixes a wrong quantity.', 'and so is the date');
select throws_ok(format($$select public.inventory_change_movement(%L, pg_temp.today(), null, null, null, null, null)$$,
  (select movement_id from public.inventory_counts where id = '00000000-0000-4000-c3a0-000000000041')),
  '23514', 'A count made this adjustment, so it can''t be changed.', 'a count''s adjustment cannot be changed');
reset role;

select * from finish();
rollback;
