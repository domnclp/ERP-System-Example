-- INV-10, INV-11: the Year-end count of a stockroom, its refusals, its December 31 date and access.
begin;
select plan(22);

-- 'counter' is the starter Admin with View and Create; 'approver' a new account with View and Approve.
create function pg_temp.act_as(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;
-- Every active item in the test stockroom, the bolt counted at 50, the nut at 98 and the rest at their balance.
create function pg_temp.year_end_rows(p_skip text default '') returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'item', i.id, 'counted', case i.id::text
      when current_setting('test.bolt') then 50 when current_setting('test.nut') then 98 else b.balance end))
  from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
  join public.inventory_balances b on b.item_id = i.id
  where c.stockroom::text = current_setting('test.room') and i.archived_at is null and i.id::text <> p_skip;
$$;
create function pg_temp.send(p_id text, p_year integer, p_rows jsonb) returns void language sql as $$
  select public.inventory_send_year_end_count(p_id::uuid, current_setting('test.room')::public.inventory_stockroom, p_year, p_rows);
$$;
-- Sending reads today from inventory_today(), so the test runs in any month. Rolled back with the test.
create function pg_temp.set_today(p_on date) returns void language plpgsql as $$
begin
  execute format('create or replace function public.inventory_today() returns date language sql stable set search_path = '''' as %L',
    format('select %L::date', p_on));
end;
$$;
create function pg_temp.adjusted_on(p_item text) returns date language sql as $$
  select m.moved_on from public.inventory_counts k join public.inventory_movements m on m.id = k.movement_id
  where k.item_id = current_setting('test.' || p_item)::uuid and k.year_end_count_id is not null;
$$;

insert into public.inventory_items (id, category_id, name, unit)
  select v.id, c.id, v.name, 'piece' from public.inventory_categories c,
    (values ('00000000-0000-4000-c3a0-000000000001'::uuid, 'Year-end test bolt'), ('00000000-0000-4000-c3a0-000000000002', 'Year-end test nut')) v(id, name)
  where c.name = 'Bolts';
select set_config('test.bolt', '00000000-0000-4000-c3a0-000000000001', true);
select set_config('test.nut', '00000000-0000-4000-c3a0-000000000002', true);
select set_config('test.room', (select stockroom::text from public.inventory_categories where name = 'Bolts'), true);
select set_config('test.year', extract(year from (now() at time zone 'Asia/Manila'))::text, true);
-- Counts the test data left waiting would block the stockroom.
update public.inventory_counts set state = 'refused', decided_at = now() where state = 'waiting';

select set_config('test.counter', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.approver', 'c3a00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.approver')::uuid, 'year-end@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.approver')::uuid, 'year-end@example.test', 'Year-end approver', role_id from public.admin_accounts
  where user_id = current_setting('test.counter')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.counter')::uuid, 'inventory', 'view'), (current_setting('test.counter')::uuid, 'inventory', 'create'),
  (current_setting('test.approver')::uuid, 'inventory', 'view'), (current_setting('test.approver')::uuid, 'inventory', 'approve')
  on conflict do nothing;

select pg_temp.set_today(make_date(current_setting('test.year')::integer, 12, 20));

-- Opening balances of 100 each, dated today.
select pg_temp.act_as('counter');
select public.inventory_save_count('00000000-0000-4000-c3a0-000000000011', current_setting('test.bolt')::uuid, 100);
select public.inventory_save_count('00000000-0000-4000-c3a0-000000000012', current_setting('test.nut')::uuid, 100);
reset role;

select pg_temp.act_as('approver');
select throws_ok(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000020', %s, pg_temp.year_end_rows())$$, current_setting('test.year')),
  '42501', null, 'without Inventory Create a Year-end count cannot be sent');
reset role;

select pg_temp.act_as('counter');
select throws_ok(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000021', %s, pg_temp.year_end_rows(current_setting('test.nut')))$$, current_setting('test.year')),
  '23514', '1 item still needs a number. Refresh the page to see every item, count it, then send.', 'an active item with no number is refused');
reset role;
select pg_temp.set_today(make_date(current_setting('test.year')::integer, 1, 10));
select pg_temp.act_as('counter');
select throws_like(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000022', %s, pg_temp.year_end_rows())$$, current_setting('test.year')::integer - 1),
  format('A movement in this stockroom is dated %%, after Dec 31, %s. The count must come first: change that movement''s date or cancel it, then send.',
    current_setting('test.year')::integer - 1),
  'a movement dated after December 31 is refused');
select throws_ok(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000027', %s, pg_temp.year_end_rows())$$, current_setting('test.year')),
  '23514', 'A Year-end count is sent in December, or in January for the year that just ended. Refresh the page.',
  'in January this year''s count is refused');
reset role;
select pg_temp.set_today(make_date(current_setting('test.year')::integer, 6, 15));
select pg_temp.act_as('counter');
select throws_ok(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000028', %s, pg_temp.year_end_rows())$$, current_setting('test.year')),
  '23514', 'A Year-end count is sent in December, or in January for the year that just ended. Refresh the page.',
  'in June no Year-end count is sent');
reset role;
select pg_temp.set_today(make_date(current_setting('test.year')::integer, 12, 20));
select pg_temp.act_as('counter');
select throws_ok(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000023', %s, pg_temp.year_end_rows())$$, current_setting('test.year')::integer + 1),
  '23514', 'A Year-end count is sent in December, or in January for the year that just ended. Refresh the page.', 'a year still to come is refused');

-- A waiting count on one item blocks the stockroom.
select is(public.inventory_save_count('00000000-0000-4000-c3a0-000000000013', current_setting('test.bolt')::uuid, 80)::text, 'waiting', 'a count is waiting');
select throws_ok(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000024', %s, pg_temp.year_end_rows())$$, current_setting('test.year')),
  '23514', 'An item in this stockroom has a count waiting for approval. Have it decided on Waiting counts, then send.',
  'a count waiting in the stockroom is refused');
reset role;
select pg_temp.act_as('approver');
select public.inventory_decide_count('00000000-0000-4000-c3a0-000000000013', false);
reset role;

select pg_temp.act_as('counter');
select lives_ok(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000025', %s, pg_temp.year_end_rows())$$, current_setting('test.year')),
  'with every item counted the Year-end count is sent');
select is((select state::text from public.inventory_counts where item_id = current_setting('test.nut')::uuid and year_end_count_id is not null),
  'applied', 'a difference within 2% is applied');
select is(pg_temp.adjusted_on('nut'), make_date(current_setting('test.year')::integer, 12, 31), 'its adjustment is dated December 31');
select is((select state::text from public.inventory_counts where item_id = current_setting('test.bolt')::uuid and year_end_count_id is not null),
  'waiting', 'a bigger difference waits for approval');
select is((select count(*)::integer from public.inventory_counts where year_end_count_id = '00000000-0000-4000-c3a0-000000000025'),
  (select count(*)::integer from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
    where c.stockroom::text = current_setting('test.room') and i.archived_at is null), 'every active item in the stockroom is counted');
select lives_ok(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000025', %s, pg_temp.year_end_rows())$$, current_setting('test.year')),
  'sending the same Year-end count again changes nothing');
select throws_ok(format($$select pg_temp.send('00000000-0000-4000-c3a0-000000000026', %s, pg_temp.year_end_rows())$$, current_setting('test.year')),
  '23514', null, 'a second Year-end count for the same stockroom and year is refused');
select is((select count(*)::integer from public.inventory_year_end_counts where id = '00000000-0000-4000-c3a0-000000000025'), 1,
  'Inventory View reads the Year-end count');
select throws_ok($$delete from public.inventory_year_end_counts$$, '42501', null, 'a Year-end count cannot be deleted');
reset role;

-- The sent count fixes the stockroom's stock up to Dec 31. Receipts as trusted code, so only the guard can refuse them.
select set_config('test.fixed', format('The %s stockroom''s Year-end count for %s is sent, so its stock up to Dec 31 is fixed. Date this in %s.',
  current_setting('test.room'), current_setting('test.year'), current_setting('test.year')::integer + 1), true);
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
insert into public.inventory_suppliers (id, name, address) values ('00000000-0000-4000-c3a0-000000000041', 'Year-end count hardware', 'Test address');
insert into public.inventory_movements (id, kind, moved_on, recorded_by, supplier_id, proof_kind, proof_number, photo_path, employee_id) values
  ('00000000-0000-4000-c3a0-000000000051', 'Receipt', make_date(current_setting('test.year')::integer, 12, 30), current_setting('test.counter')::uuid,
    '00000000-0000-4000-c3a0-000000000041', 'Sales invoice', 'SI-YC1', 'movements/test/year-end-count-1.jpg', current_setting('test.employee')::uuid),
  ('00000000-0000-4000-c3a0-000000000052', 'Receipt', make_date(current_setting('test.year')::integer + 1, 1, 2), current_setting('test.counter')::uuid,
    '00000000-0000-4000-c3a0-000000000041', 'Sales invoice', 'SI-YC2', 'movements/test/year-end-count-2.jpg', current_setting('test.employee')::uuid);
select throws_ok($$insert into public.inventory_movement_lines (id, movement_id, item_id, quantity, line_total)
    values (gen_random_uuid(), '00000000-0000-4000-c3a0-000000000051', current_setting('test.nut')::uuid, 5, 50)$$,
  '23514', current_setting('test.fixed'), 'a movement dated Dec 30 after the count is refused');
select lives_ok($$insert into public.inventory_movement_lines (id, movement_id, item_id, quantity, line_total)
    values (gen_random_uuid(), '00000000-0000-4000-c3a0-000000000052', current_setting('test.nut')::uuid, 5, 50)$$,
  'one dated Jan 2 is recorded');
select throws_ok($$update public.inventory_movements set moved_on = make_date(current_setting('test.year')::integer, 12, 30)
    where id = '00000000-0000-4000-c3a0-000000000052'$$,
  '23514', current_setting('test.fixed'), 'and can''t be moved back to Dec 30');

select pg_temp.act_as('approver');
select public.inventory_decide_count((select id from public.inventory_counts
  where item_id = current_setting('test.bolt')::uuid and year_end_count_id is not null), true);
select is(pg_temp.adjusted_on('bolt'), make_date(current_setting('test.year')::integer, 12, 31), 'an approved difference is dated December 31 too');
select is((select balance from public.inventory_balances where item_id = current_setting('test.bolt')::uuid), 50.00, 'and the balance matches the count');
reset role;

select * from finish();
rollback;
