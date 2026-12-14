-- INV-20: saving the Year-end list, its refusals, the copied lines, the guard and access.
begin;
select plan(18);

-- 'counter' is the starter Admin with View and Create; 'approver' a new account with View and Approve.
create function pg_temp.act_as(p_who text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', p_aal)::text, true);
  set local role authenticated;
end;
$$;
-- Every active item in a stockroom counted at its balance, the bolt at p_bolt.
create function pg_temp.send(p_id text, p_room text, p_bolt numeric default null) returns void language sql as $$
  select public.inventory_send_year_end_count(p_id::uuid, p_room::public.inventory_stockroom, current_setting('test.year')::integer,
    (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'item', i.id,
        'counted', case when i.id::text = current_setting('test.bolt') then coalesce(p_bolt, b.balance) else b.balance end))
      from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
      join public.inventory_balances b on b.item_id = i.id
      where c.stockroom::text = p_room and i.archived_at is null));
$$;
-- Each item with stock at Dec 31, its quantity and average, as the page sends them. p_extra adds to the bolt's
-- quantity; p_cost replaces its unit cost.
create function pg_temp.lines(p_extra numeric default 0, p_cost numeric default null) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('item', i.id,
    'quantity', a.balance + case when i.id::text = current_setting('test.bolt') then p_extra else 0 end,
    'unit_cost', case when i.id::text = current_setting('test.bolt') then coalesce(p_cost, a.average) else a.average end))
  from public.inventory_items i cross join lateral public.inventory_average_at(i.id, make_date(current_setting('test.year')::integer, 12, 31)) a
  where a.balance <> 0;
$$;
create function pg_temp.save(p_id text, p_lines jsonb) returns void language sql as $$
  select public.inventory_save_year_end_list(p_id::uuid, current_setting('test.year')::integer, p_lines);
$$;

insert into public.inventory_items (id, category_id, name, size, unit)
  select '00000000-0000-4000-c3b0-000000000001', c.id, 'Year-end list bolt', 'M10', 'piece' from public.inventory_categories c where c.name = 'Bolts';
select set_config('test.bolt', '00000000-0000-4000-c3b0-000000000001', true);
select set_config('test.room', (select stockroom::text from public.inventory_categories where name = 'Bolts'), true);
select set_config('test.other', (select stockroom::text from public.inventory_categories where stockroom::text <> current_setting('test.room') limit 1), true);
select set_config('test.year', extract(year from (now() at time zone 'Asia/Manila'))::text, true);
-- Sending a Year-end count reads today from inventory_today(): Dec 20 of this year, so the test runs in any month.
create or replace function public.inventory_today() returns date language sql stable set search_path = '' as $$
  select make_date(extract(year from (now() at time zone 'Asia/Manila'))::integer, 12, 20);
$$;
-- Counts the test data left waiting would block both stockrooms.
update public.inventory_counts set state = 'refused', decided_at = now() where state = 'waiting';

select set_config('test.counter', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.approver', 'c3b00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.approver')::uuid, 'year-end-list@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.approver')::uuid, 'year-end-list@example.test', 'Year-end list approver', role_id from public.admin_accounts
  where user_id = current_setting('test.counter')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.counter')::uuid, 'inventory', 'view'), (current_setting('test.counter')::uuid, 'inventory', 'create'),
  (current_setting('test.approver')::uuid, 'inventory', 'view'), (current_setting('test.approver')::uuid, 'inventory', 'approve')
  on conflict do nothing;

-- The bolt's history, an hour apart today: an opening balance of 100 at 10.00, a receipt of 50 at 24.00 (average
-- 14.666…), 10 returned to that supplier at 24.00 (average 14.00) and 40 released (average still 14.00). 100 left.
-- The same history is pinned in lib/year-end.test.ts, so the app's average and this one agree.
insert into public.inventory_suppliers (id, name, address) values ('00000000-0000-4000-c3b0-000000000041', 'Year-end list hardware', 'Test address');
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_at, recorded_by, reason, supplier_id, proof_kind, proof_number,
    photo_path, employee_id, linked_id, job_order_number) values
  ('00000000-0000-4000-c3b0-000000000051', 'Adjustment', current_setting('test.room')::public.inventory_stockroom, current_date, now() - interval '4 hours',
    current_setting('test.counter')::uuid, 'Opening balance', null, null, null, null, null, null, null),
  ('00000000-0000-4000-c3b0-000000000052', 'Receipt', null, current_date, now() - interval '3 hours',
    current_setting('test.counter')::uuid, null, '00000000-0000-4000-c3b0-000000000041', 'Sales invoice', 'SI-YE1', 'movements/test/year-end-list.jpg',
    current_setting('test.employee')::uuid, null, null);
insert into public.inventory_movement_lines (id, movement_id, item_id, quantity, line_total) values
  (gen_random_uuid(), '00000000-0000-4000-c3b0-000000000051', current_setting('test.bolt')::uuid, 100, 1000),
  (gen_random_uuid(), '00000000-0000-4000-c3b0-000000000052', current_setting('test.bolt')::uuid, 50, 1200);
insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_at, recorded_by, reason, linked_id, employee_id, job_order_number) values
  ('00000000-0000-4000-c3b0-000000000053', 'Return to supplier', null, current_date, now() - interval '2 hours',
    current_setting('test.counter')::uuid, 'Torn', '00000000-0000-4000-c3b0-000000000052', null, null),
  ('00000000-0000-4000-c3b0-000000000054', 'Release', current_setting('test.room')::public.inventory_stockroom, current_date, now() - interval '1 hour',
    current_setting('test.counter')::uuid, null, null, current_setting('test.employee')::uuid, 'JO-YE1');
insert into public.inventory_movement_lines (id, movement_id, item_id, quantity) values
  (gen_random_uuid(), '00000000-0000-4000-c3b0-000000000053', current_setting('test.bolt')::uuid, 10),
  (gen_random_uuid(), '00000000-0000-4000-c3b0-000000000054', current_setting('test.bolt')::uuid, 40);

-- The other stockroom's Year-end count.
select pg_temp.act_as('counter');
select pg_temp.send('00000000-0000-4000-c3b0-000000000021', current_setting('test.other'));
reset role;

select pg_temp.act_as('approver');
select throws_ok($$select pg_temp.save('00000000-0000-4000-c3b0-000000000031', pg_temp.lines())$$,
  '23514', format('Send both stockrooms'' Year-end counts for %s first.', current_setting('test.year')), 'a stockroom with no Year-end count is refused');
reset role;

-- The bolt's Year-end count is 50 off, so it waits.
select pg_temp.act_as('counter');
select pg_temp.send('00000000-0000-4000-c3b0-000000000022', current_setting('test.room'), 50);
select throws_ok($$select pg_temp.save('00000000-0000-4000-c3b0-000000000032', pg_temp.lines())$$,
  '42501', null, 'without Inventory Approve the list cannot be saved');
reset role;

select pg_temp.act_as('approver');
select throws_ok($$select pg_temp.save('00000000-0000-4000-c3b0-000000000033', pg_temp.lines())$$,
  '23514', 'A Year-end count difference is waiting for approval. Have it decided on Waiting counts, then save.', 'a difference waiting is refused');
select public.inventory_decide_count((select id from public.inventory_counts where item_id = current_setting('test.bolt')::uuid and state = 'waiting'), false);

select throws_ok($$select pg_temp.save('00000000-0000-4000-c3b0-000000000034', pg_temp.lines(1))$$,
  '23514', 'Stock or a price changed while you looked. Refresh the page, then save.', 'a quantity that isn''t the stock at Dec 31 is refused');
select throws_ok($$select pg_temp.save('00000000-0000-4000-c3b0-000000000035', pg_temp.lines() - 0)$$,
  '23514', 'Stock or a price changed while you looked. Refresh the page, then save.', 'an item with stock left out is refused');
select throws_ok($$select pg_temp.save('00000000-0000-4000-c3b0-000000000038', pg_temp.lines(0, 14.01))$$,
  '23514', 'Stock or a price changed while you looked. Refresh the page, then save.', 'a unit cost a centavo off the average is refused');
select lives_ok($$select pg_temp.save('00000000-0000-4000-c3b0-000000000036', pg_temp.lines(0, 14))$$, 'with both counts decided the list is saved');
select results_eq(
  $$select stockroom::text, item, unit, quantity, round(unit_cost, 6), total_cost from public.inventory_year_end_list_lines
    where list_id = '00000000-0000-4000-c3b0-000000000036' and item_id = current_setting('test.bolt')::uuid$$,
  $$values (current_setting('test.room'), 'Year-end list bolt M10', 'piece', 100.00::numeric(12, 2), 14.000000::numeric, 1400.00::numeric(14, 2))$$,
  'a line copies the stockroom, name and unit, and works out the average and total from the history');
select is((select count(*)::integer from public.inventory_year_end_list_lines where list_id = '00000000-0000-4000-c3b0-000000000036'),
  (select count(*)::integer from public.inventory_balances where balance <> 0), 'every item with stock is on the list');
select is((select saved_by::text from public.inventory_year_end_lists where id = '00000000-0000-4000-c3b0-000000000036'),
  current_setting('test.approver'), 'it records who saved it');
select lives_ok($$select pg_temp.save('00000000-0000-4000-c3b0-000000000036', pg_temp.lines())$$, 'saving the same list again changes nothing');
select throws_ok($$select pg_temp.save('00000000-0000-4000-c3b0-000000000037', pg_temp.lines())$$,
  '23514', format('The Year-end list for %s is already saved.', current_setting('test.year')), 'a second list for the same year is refused');
select throws_ok($$update public.inventory_year_end_list_lines set quantity = 1$$, '42501', null, 'Inventory Approve cannot change a line');
select throws_ok($$delete from public.inventory_year_end_lists$$, '42501', null, 'or delete the list');
reset role;

select pg_temp.act_as('counter');
select is((select count(*)::integer from public.inventory_year_end_lists where id = '00000000-0000-4000-c3b0-000000000036'), 1,
  'Inventory View reads the list');
reset role;
select pg_temp.act_as('counter', 'aal1');
select is((select count(*)::integer from public.inventory_year_end_list_lines), 0, 'without Inventory View no line is read');
reset role;

-- The guard holds for trusted code too.
select throws_ok($$update public.inventory_year_end_list_lines set unit_cost = 2$$, '42501', 'A saved Year-end list never changes.',
  'the database refuses any change to a line');
select throws_ok($$delete from public.inventory_year_end_list_lines$$, '42501', 'A saved Year-end list never changes.',
  'and any delete');

select * from finish();
rollback;
