-- INV-7, INV-9, INV-11: cancelling a movement, its refusals, and what a cancelled movement counts for.
begin;
select plan(25);

-- 'recorder' is the starter Admin with View and Create; 'editor' a new account with View and Edit.
create function pg_temp.act_as(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Manila')::date $$;
create function pg_temp.id(p_n text) returns uuid language sql as $$ select ('00000000-0000-4000-c4a0-0000000000' || p_n)::uuid $$;
create function pg_temp.photo(p_n text) returns text language sql as $$
  select 'movements/' || current_setting('test.recorder') || '/00000000-0000-4000-c4a0-0000000000' || p_n || '.jpg';
$$;
create function pg_temp.cancel(p_n text, p_reason text default 'Saved twice') returns void language sql as $$
  select public.inventory_cancel_movement(pg_temp.id(p_n), p_reason);
$$;
create function pg_temp.receipt(p_n text, p_quantity numeric) returns void language sql as $$
  select public.inventory_record_receipt(pg_temp.id(p_n), pg_temp.today(), 'Cancel test supplier', 'Sales invoice', 'SI-' || p_n,
    pg_temp.photo(p_n), current_setting('test.employee')::uuid,
    jsonb_build_array(jsonb_build_object('item', pg_temp.id('01'), 'quantity', p_quantity, 'total', p_quantity * 100)),
    p_supplier_address => 'Sample City');
$$;
create function pg_temp.release(p_n text, p_item text, p_quantity numeric) returns void language sql as $$
  select public.inventory_record_issue(pg_temp.id(p_n), 'Materials', pg_temp.today(), current_setting('test.employee')::uuid, 'JO-1', null,
    jsonb_build_array(jsonb_build_object('item', pg_temp.id(p_item), 'quantity', p_quantity)));
$$;
create function pg_temp.give_back(p_n text, p_receipt text, p_quantity numeric) returns text language sql as $$
  select public.inventory_record_return(pg_temp.id(p_n), pg_temp.id(p_receipt), pg_temp.today(), 'Bent', null,
    jsonb_build_array(jsonb_build_object('item', pg_temp.id('01'), 'quantity', p_quantity)))::text;
$$;
create function pg_temp.balance(p_item text) returns numeric language sql as $$
  select balance from public.inventory_balances where item_id = pg_temp.id(p_item);
$$;
create function pg_temp.count(p_n text, p_item text, p_counted numeric) returns text language sql as $$
  select public.inventory_save_count(pg_temp.id(p_n), pg_temp.id(p_item), p_counted)::text;
$$;

insert into public.inventory_items (id, category_id, name, unit)
  select v.id, c.id, v.name, 'piece' from public.inventory_categories c,
    (values (pg_temp.id('01'), 'Cancel test bolt'), (pg_temp.id('02'), 'Cancel test washer')) v(id, name)
  where c.name = 'Bolts';
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
select set_config('test.recorder', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.editor', 'c4a00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.editor')::uuid, 'cancel-editor@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.editor')::uuid, 'cancel-editor@example.test', 'Cancel Editor', role_id from public.admin_accounts
  where user_id = current_setting('test.recorder')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.recorder')::uuid, 'inventory', 'view'), (current_setting('test.recorder')::uuid, 'inventory', 'create'),
  (current_setting('test.editor')::uuid, 'inventory', 'view'), (current_setting('test.editor')::uuid, 'inventory', 'edit');
insert into storage.objects (bucket_id, name, metadata) values
  ('inventory', pg_temp.photo('11'), '{"mimetype":"image/jpeg"}'), ('inventory', pg_temp.photo('12'), '{"mimetype":"image/jpeg"}');

-- Receipt 11 brings 10 bolts, receipt 12 the same 10 saved twice, and release 21 takes 15, leaving 5.
select pg_temp.act_as('recorder');
select pg_temp.receipt('11', 10);
select pg_temp.receipt('12', 10);
select pg_temp.release('21', '01', 15);
select throws_ok($$select pg_temp.cancel('21')$$, '42501', null, 'without Inventory Edit a movement cannot be cancelled');
reset role;

select pg_temp.act_as('editor');
select throws_ok($$select public.inventory_cancel_movement(gen_random_uuid(), 'Gone')$$, '23514',
  'This movement is unavailable. Refresh the page.', 'a movement that is not there is refused');
select throws_ok($$select pg_temp.cancel('21', '  ')$$, '23514', 'Enter why this is cancelled.', 'a cancel needs a reason');
select throws_ok($$select pg_temp.cancel('21', repeat('x', 201))$$, '23514', 'Keep the reason under 200 characters.',
  'a reason over 200 characters is refused');
select throws_ok($$select pg_temp.cancel('12')$$, '23514',
  format('Cancelling this leaves Cancel test bolt below 0 on %s. Cancel or change what took that stock first.', to_char(pg_temp.today(), 'Mon FMDD, YYYY')),
  'a cancel that leaves a balance below 0 is refused');
select lives_ok($$select pg_temp.cancel('21', 'Recorded by mistake')$$, 'a release is cancelled');
select is(pg_temp.balance('01'), 20.00, 'a cancelled release gives its stock back');
select throws_ok($$select pg_temp.cancel('21')$$, '23514', 'Someone already cancelled this. Refresh the page.', 'a cancel cannot be repeated');
select lives_ok($$select pg_temp.cancel('12')$$, 'the receipt saved twice is cancelled');
select is(pg_temp.balance('01'), 10.00, 'a cancelled receipt is out of inventory_balances');
select throws_ok($$select public.inventory_change_movement(pg_temp.id('12'), pg_temp.today(), current_setting('test.employee')::uuid, null, 'SI-12', null,
  '[]', (select supplier_id from public.inventory_movements where id = pg_temp.id('12')), 'Sales invoice')$$, '23514',
  'This movement was cancelled, so it can''t be changed.', 'a cancelled movement cannot be changed');
select is((select row(cancel_reason, cancelled_by, quantity)::text from public.inventory_stock_card(pg_temp.id('01')) where movement_id = pg_temp.id('12')),
  '("Saved twice","Cancel Editor",10.00)', 'the stock card still lists a cancelled line with its reason and who cancelled it');
select is((select count(*) from public.inventory_stock_card_changes(pg_temp.id('01'))), 0::bigint, 'a cancel is not listed as a change');
select is((select row(cancel_reason, cancelled_by, cancelled_at is not null)::text from public.inventory_report_lines() where movement_id = pg_temp.id('12')),
  '("Saved twice","Cancel Editor",t)', 'Receipts and Movements get a cancelled line''s reason, who and when');
reset role;
select ok(exists (select from public.inventory_changes where movement_id = pg_temp.id('12') and old ? 'cancelled_at'), 'a cancel is logged in the change log');
select throws_ok($$update public.inventory_movements set cancelled_at = null, cancelled_by = null, cancel_reason = null where id = pg_temp.id('12')$$,
  '23514', 'This movement was cancelled, so it can''t be changed.', 'a cancel cannot be undone');

-- The cancelled receipt counts for nothing: a release finds 10, and nothing comes back on it.
select pg_temp.act_as('recorder');
select throws_ok($$select pg_temp.release('22', '01', 11)$$, '23514', 'Cancel test bolt has an available stock of 10 piece. Lower the quantity.',
  'a cancelled receipt is out of the below-0 check');
select throws_ok($$select pg_temp.give_back('31', '12', 1)$$, '23514', 'This receipt was cancelled, so nothing can come back on it.',
  'a return cannot take from a cancelled receipt');
select pg_temp.give_back('32', '11', 2);
reset role;

select pg_temp.act_as('editor');
select throws_ok($$select pg_temp.cancel('11')$$, '23514', 'Stock came back on this. Cancel the return first.',
  'a movement with a return that is not cancelled is refused');
select lives_ok($$select pg_temp.cancel('32', 'Never sent back')$$, 'a return is cancelled');
reset role;

-- INV-9: a count saved after the receipt was recorded locks it.
update public.inventory_movements set recorded_at = recorded_at - interval '1 minute' where id = pg_temp.id('11');
select pg_temp.act_as('recorder');
select pg_temp.count('41', '01', 10);
reset role;
select pg_temp.act_as('editor');
select throws_ok($$select pg_temp.cancel('11')$$, '23514',
  format('This movement is locked: Cancel test bolt was counted on %s. A count fixes a wrong quantity.', to_char(now() at time zone 'Asia/Manila', 'Mon FMDD, YYYY')),
  'a movement under the count lock is refused');
select is((select array_agg(locked order by movement_id) from public.inventory_report_lines() where movement_id in (pg_temp.id('11'), pg_temp.id('12'))),
  '{t,f}', 'Receipts gets the count lock: on receipt 11, recorded before the count, and not on receipt 12');
reset role;
select pg_temp.act_as('recorder');
select lives_ok($$select pg_temp.give_back('33', '11', 9)$$, 'a cancelled return leaves what it took to come back again');
reset role;

-- A count's adjustment can't be cancelled. INV-11: a cancelled release doesn't restart the 2% window.
select pg_temp.act_as('recorder');
select pg_temp.count('42', '02', 100);
select pg_temp.count('43', '02', 99);
select pg_temp.release('23', '02', 1);
reset role;
update public.inventory_movements set recorded_at = now() + interval '1 minute' where id = pg_temp.id('23');
select pg_temp.act_as('editor');
select throws_ok(format('select public.inventory_cancel_movement(%L, %L)', (select movement_id from public.inventory_counts where id = pg_temp.id('42')), 'Wrong'),
  '23514', 'A count made this adjustment, so it can''t be cancelled. Count the item again to fix it.', 'a count''s adjustment cannot be cancelled');
select pg_temp.cancel('23');
reset role;
select pg_temp.act_as('recorder');
select is(pg_temp.count('44', '02', 97.5), 'waiting', 'the 1 already applied still counts toward the 2%, so the count waits');
reset role;

select * from finish();
rollback;
