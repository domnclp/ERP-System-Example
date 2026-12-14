-- INV-10, INV-11, INV-12: counts, the 2% rule, approving, refusing and opening balances.
begin;
select plan(28);

-- 'counter' is the starter Admin with View and Create; 'approver' a new account with View and Approve.
create function pg_temp.act_as(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;
create function pg_temp.count(p_id text, p_item text, p_counted numeric) returns text language sql as $$
  select public.inventory_save_count(p_id::uuid, current_setting('test.' || p_item)::uuid, p_counted)::text;
$$;
create function pg_temp.balance(p_item text) returns numeric language sql as $$
  select balance from public.inventory_balances where item_id = current_setting('test.' || p_item)::uuid;
$$;

-- Fresh items with no movements and no counts.
insert into public.inventory_items (id, category_id, name, unit)
  select v.id, c.id, v.name, 'piece' from public.inventory_categories c,
    (values ('00000000-0000-4000-c2a0-000000000001'::uuid, 'Count test bolt'), ('00000000-0000-4000-c2a0-000000000002', 'Count test nut'),
      ('00000000-0000-4000-c2a0-000000000003', 'Count test washer'), ('00000000-0000-4000-c2a0-000000000004', 'Count test pin')) v(id, name)
  where c.name = 'Bolts';
select set_config('test.bolt', '00000000-0000-4000-c2a0-000000000001', true);
select set_config('test.nut', '00000000-0000-4000-c2a0-000000000002', true);
select set_config('test.washer', '00000000-0000-4000-c2a0-000000000003', true);
select set_config('test.pin', '00000000-0000-4000-c2a0-000000000004', true);

select set_config('test.counter', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.approver', 'c2a00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.approver')::uuid, 'approver@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.approver')::uuid, 'approver@example.test', 'Approver', role_id from public.admin_accounts
  where user_id = current_setting('test.counter')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.counter')::uuid, 'inventory', 'view'), (current_setting('test.counter')::uuid, 'inventory', 'create'),
  (current_setting('test.approver')::uuid, 'inventory', 'view'), (current_setting('test.approver')::uuid, 'inventory', 'approve');

select pg_temp.act_as('approver');
select throws_ok($$select pg_temp.count('00000000-0000-4000-c2a0-000000000010', 'bolt', 50)$$,
  '42501', null, 'without Inventory Create a count cannot be saved');
reset role;

-- INV-12: the first count of an untouched item is its opening balance, whatever the difference.
select pg_temp.act_as('counter');
select is(pg_temp.count('00000000-0000-4000-c2a0-000000000011', 'bolt', 50), 'applied', 'the first count of an untouched item is applied');
select is(pg_temp.balance('bolt'), 50.00, 'it becomes the opening balance');
select is((select m.reason from public.inventory_movements m join public.inventory_counts k on k.movement_id = m.id
  where k.id = '00000000-0000-4000-c2a0-000000000011'), 'Opening balance', 'as an adjustment with the reason Opening balance');
select is(pg_temp.count('00000000-0000-4000-c2a0-000000000011', 'bolt', 50), 'applied', 'saving the same count again changes nothing');
select is(pg_temp.balance('bolt'), 50.00, 'and adds no second adjustment');

-- INV-11: within 2% the adjustment is made at once.
select is(pg_temp.count('00000000-0000-4000-c2a0-000000000012', 'bolt', 49), 'applied', 'a difference of 2% is applied');
select is(pg_temp.balance('bolt'), 49.00, 'and the balance matches the shelf');
select is((select reason from public.inventory_stock_card(current_setting('test.bolt')::uuid) where quantity = -1), 'Count difference',
  'the stock card shows the adjustment with its reason');
select is((select moved_since_count from public.inventory_count_status where item_id = current_setting('test.bolt')::uuid), false,
  'a count''s own adjustment is not a movement since the count');

-- Over 2% it waits, and the balance stays as recorded.
select is(pg_temp.count('00000000-0000-4000-c2a0-000000000013', 'bolt', 40), 'waiting', 'a bigger difference waits');
select is(pg_temp.balance('bolt'), 49.00, 'the balance stays as recorded');
select throws_ok($$select pg_temp.count('00000000-0000-4000-c2a0-000000000014', 'bolt', 41)$$,
  '23514', 'This item has a count waiting for approval.', 'an item with a waiting count cannot be counted again');
select throws_ok($$select public.inventory_decide_count('00000000-0000-4000-c2a0-000000000013', true)$$,
  '42501', null, 'without Inventory Approve a difference cannot be decided');
select throws_ok($$delete from public.inventory_counts$$, '42501', null, 'counts cannot be deleted');
reset role;

select pg_temp.act_as('approver');
select lives_ok($$select public.inventory_decide_count('00000000-0000-4000-c2a0-000000000013', true)$$, 'Inventory Approve approves a difference');
select is(pg_temp.balance('bolt'), 40.00, 'approving makes the adjustment');
select throws_ok($$select public.inventory_decide_count('00000000-0000-4000-c2a0-000000000013', false)$$,
  '23514', 'This count was already decided. Refresh the page.', 'a decided count cannot be decided again');
reset role;

-- Refusing makes no adjustment and puts the item back on the count list.
select pg_temp.act_as('counter');
select pg_temp.count('00000000-0000-4000-c2a0-000000000015', 'bolt', 30);
reset role;
select pg_temp.act_as('approver');
select public.inventory_decide_count('00000000-0000-4000-c2a0-000000000015', false);
select is(pg_temp.balance('bolt'), 40.00, 'refusing makes no adjustment');
reset role;
-- now() is fixed inside a transaction, so the earlier counts are moved back to give an order.
select set_config('request.jwt.claims', '', true);
update public.inventory_counts set counted_at = counted_at - interval '1 hour' where id <> '00000000-0000-4000-c2a0-000000000015';
select pg_temp.act_as('approver');
select is((select last_state::text from public.inventory_count_status where item_id = current_setting('test.bolt')::uuid), 'refused',
  'the refused count is the item''s last count, so it goes back on the list');
reset role;

-- A balance of 0 has no tolerance. An opening count of 0 makes no adjustment.
select pg_temp.act_as('counter');
select is(pg_temp.count('00000000-0000-4000-c2a0-000000000016', 'nut', 0), 'applied', 'an opening count of 0 is applied');
select is((select movement_id from public.inventory_counts where id = '00000000-0000-4000-c2a0-000000000016'), null,
  'with no adjustment');
select is(pg_temp.count('00000000-0000-4000-c2a0-000000000017', 'nut', 0.01), 'waiting', 'at a balance of 0 any difference waits');
reset role;

-- The 2% covers every difference applied without approval since the last other movement.
select pg_temp.act_as('counter');
select pg_temp.count('00000000-0000-4000-c2a0-000000000021', 'washer', 100);
select is(pg_temp.count('00000000-0000-4000-c2a0-000000000022', 'washer', 99), 'applied', 'a first small difference is applied');
select is(pg_temp.count('00000000-0000-4000-c2a0-000000000023', 'washer', 98), 'applied', 'a second one is applied while the total stays within 2%');
select is(pg_temp.count('00000000-0000-4000-c2a0-000000000024', 'washer', 97), 'waiting', 'once the total passes 2% the count waits');
select is(pg_temp.balance('washer'), 98.00, 'so repeated counts cannot take stock away 2% at a time');
reset role;

-- Whoever counted can't decide their own count.
select set_config('request.jwt.claims', '', true);
insert into public.permission_grants (user_id, module, action) values (current_setting('test.approver')::uuid, 'inventory', 'create');
select pg_temp.act_as('approver');
select pg_temp.count('00000000-0000-4000-c2a0-000000000031', 'pin', 10);
select pg_temp.count('00000000-0000-4000-c2a0-000000000032', 'pin', 5);
select throws_ok($$select public.inventory_decide_count('00000000-0000-4000-c2a0-000000000032', true)$$,
  '23514', 'You counted this item, so someone else with Inventory Approve decides it.', 'the counter cannot approve their own count');
reset role;

select * from finish();
rollback;
