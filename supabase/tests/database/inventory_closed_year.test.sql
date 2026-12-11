-- INV-20, ADR 0008: a saved Year-end list closes its year, and the averages start from it.
begin;
select plan(13);

select set_config('test.year', extract(year from (now() at time zone 'Asia/Manila'))::text, true);
select set_config('test.recorder', (select user_id::text from public.admin_accounts where archived_at is null order by user_id limit 1), true);
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
select set_config('test.closed', format('Movements up to Dec 31, %s are closed: that year''s Year-end list is saved. Date the correction in %s.',
  current_setting('test.year'), current_setting('test.year')::integer + 1), true);
create function pg_temp.on(p_year_offset integer, p_month integer, p_day integer) returns date language sql as $$
  select make_date(current_setting('test.year')::integer + p_year_offset, p_month, p_day);
$$;

insert into public.inventory_items (id, category_id, name, size, unit)
  select v.id::uuid, c.id, v.name, 'M12', 'piece' from public.inventory_categories c
  cross join (values ('00000000-0000-4000-c4b0-000000000001', 'Closed year bolt'), ('00000000-0000-4000-c4b0-000000000002', 'Closed year nut')) v(id, name)
  where c.name = 'Bolts';
insert into public.inventory_suppliers (id, name, address) values ('00000000-0000-4000-c4b0-000000000041', 'Closed year hardware', 'Test address');

-- Before the list: 10 bolts at 5.00 on Jun 1.
insert into public.inventory_movements (id, kind, moved_on, recorded_by, supplier_id, proof_kind, proof_number, photo_path, employee_id) values
  ('00000000-0000-4000-c4b0-000000000051', 'Receipt', pg_temp.on(0, 6, 1), current_setting('test.recorder')::uuid,
    '00000000-0000-4000-c4b0-000000000041', 'Sales invoice', 'SI-CY1', 'movements/test/closed-year-1.jpg', current_setting('test.employee')::uuid);
insert into public.inventory_movement_lines (id, movement_id, item_id, quantity, line_total) values
  ('00000000-0000-4000-c4b0-000000000061', '00000000-0000-4000-c4b0-000000000051', '00000000-0000-4000-c4b0-000000000001', 10, 50);

-- The list for this year: the bolt as the history has it, and a made-up nut with no movements, to show the start is read.
insert into public.inventory_year_end_lists (id, year, saved_by) values
  ('00000000-0000-4000-c4b0-000000000031', current_setting('test.year')::integer, current_setting('test.recorder')::uuid);
insert into public.inventory_year_end_list_lines (list_id, stockroom, item_id, item, unit, quantity, unit_cost, total_cost)
  select '00000000-0000-4000-c4b0-000000000031', c.stockroom, v.item::uuid, v.name, 'piece', v.quantity, v.cost, v.quantity * v.cost
  from public.inventory_categories c
  cross join (values ('00000000-0000-4000-c4b0-000000000001', 'Closed year bolt M12', 10, 5), ('00000000-0000-4000-c4b0-000000000002', 'Closed year nut M12', 4, 2.5))
    v(item, name, quantity, cost)
  where c.name = 'Bolts';

select throws_ok($$insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, reason)
    select gen_random_uuid(), 'Adjustment', stockroom, pg_temp.on(0, 12, 31), current_setting('test.recorder')::uuid, 'Count difference'
    from public.inventory_categories where name = 'Bolts'$$,
  '23514', current_setting('test.closed'), 'a movement dated Dec 31 of a closed year is refused');
select throws_ok($$update public.inventory_movements set proof_number = 'SI-CY9' where id = '00000000-0000-4000-c4b0-000000000051'$$,
  '23514', current_setting('test.closed'), 'a movement in a closed year cannot change');
select throws_ok($$update public.inventory_movements set moved_on = pg_temp.on(1, 1, 2) where id = '00000000-0000-4000-c4b0-000000000051'$$,
  '23514', current_setting('test.closed'), 'or move into the new year');
select throws_ok($$update public.inventory_movements set cancelled_at = now(), cancelled_by = current_setting('test.recorder')::uuid,
    cancel_reason = 'Saved twice' where id = '00000000-0000-4000-c4b0-000000000051'$$,
  '23514', current_setting('test.closed'), 'or be cancelled');
select throws_ok($$insert into public.inventory_movement_lines (id, movement_id, item_id, quantity, line_total)
    values (gen_random_uuid(), '00000000-0000-4000-c4b0-000000000051', '00000000-0000-4000-c4b0-000000000002', 1, 1)$$,
  '23514', current_setting('test.closed'), 'its lines cannot be added');
select throws_ok($$update public.inventory_movement_lines set quantity = 9 where id = '00000000-0000-4000-c4b0-000000000061'$$,
  '23514', current_setting('test.closed'), 'changed');
select throws_ok($$delete from public.inventory_movement_lines where id = '00000000-0000-4000-c4b0-000000000061'$$,
  '23514', current_setting('test.closed'), 'or removed');

-- Jan 1 of the next year: 10 more bolts at 7.00, then 5 of the June receipt back to the supplier on Jan 2.
select lives_ok($$
  insert into public.inventory_movements (id, kind, moved_on, recorded_by, supplier_id, proof_kind, proof_number, photo_path, employee_id) values
    ('00000000-0000-4000-c4b0-000000000052', 'Receipt', pg_temp.on(1, 1, 1), current_setting('test.recorder')::uuid,
      '00000000-0000-4000-c4b0-000000000041', 'Sales invoice', 'SI-CY2', 'movements/test/closed-year-2.jpg', current_setting('test.employee')::uuid);
  insert into public.inventory_movement_lines (id, movement_id, item_id, quantity, line_total) values
    (gen_random_uuid(), '00000000-0000-4000-c4b0-000000000052', '00000000-0000-4000-c4b0-000000000001', 10, 70);
  insert into public.inventory_movements (id, kind, moved_on, recorded_by, reason, linked_id) values
    ('00000000-0000-4000-c4b0-000000000053', 'Return to supplier', pg_temp.on(1, 1, 2), current_setting('test.recorder')::uuid,
      'Torn', '00000000-0000-4000-c4b0-000000000051');
  insert into public.inventory_movement_lines (id, movement_id, item_id, quantity) values
    (gen_random_uuid(), '00000000-0000-4000-c4b0-000000000053', '00000000-0000-4000-c4b0-000000000001', 5)
$$, 'movements dated Jan 1 of the next year are recorded, a return to a closed-year receipt included');
select lives_ok($$update public.inventory_movements set proof_number = 'SI-CY3' where id = '00000000-0000-4000-c4b0-000000000052'$$,
  'and change');

-- 10 at 5.00 and 10 at 7.00 is 6.00; 5 back at 5.00 leaves 95.00 over 15.
select results_eq($$select balance, round(average, 4) from public.inventory_average_at('00000000-0000-4000-c4b0-000000000001', pg_temp.on(1, 12, 31))$$,
  $$values (15::numeric, 6.3333::numeric)$$, 'the average starts from the list and prices the return at its closed-year receipt');
select results_eq($$select balance, average from public.inventory_average_at('00000000-0000-4000-c4b0-000000000002', pg_temp.on(1, 6, 1))$$,
  $$values (4::numeric, 2.5::numeric)$$, 'an item with nothing since the list keeps its line''s quantity and unit cost');
select results_eq($$select balance, average from public.inventory_average_at('00000000-0000-4000-c4b0-000000000001', pg_temp.on(0, 12, 31))$$,
  $$values (10::numeric, 5::numeric)$$, 'the list''s own Dec 31 comes from the history before it');

select lives_ok($$update public.inventory_movements set cancelled_at = now(), cancelled_by = current_setting('test.recorder')::uuid,
    cancel_reason = 'Wrong supplier' where id = '00000000-0000-4000-c4b0-000000000053'$$, 'a movement in the new year can be cancelled');

select * from finish();
rollback;
