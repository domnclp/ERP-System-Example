-- INV-5, INV-13: each item's last receipt price and each supplier's totals, cancelled receipts left out.
begin;
select plan(4);

select set_config('test.recorder', (select user_id::text from public.admin_accounts where archived_at is null order by user_id limit 1), true);
select set_config('test.employee', (select id::text from public.employees where archived_at is null and status = 'active' order by id limit 1), true);
insert into public.inventory_items (id, category_id, name, unit)
  select v.id::uuid, c.id, v.name, 'piece' from public.inventory_categories c
  cross join (values ('00000000-0000-4000-c5a0-000000000001', 'Price read bolt'), ('00000000-0000-4000-c5a0-000000000002', 'Price read nut')) v(id, name)
  where c.name = 'Bolts';
insert into public.inventory_suppliers (id, name, address) values ('00000000-0000-4000-c5a0-000000000041', 'Price read hardware', 'Test address');

-- The bolt: 4 for 50.00 on Nov 2, then 1 for 99.00 dated Nov 1 but recorded later, and 1 for 7.00 on Nov 3, cancelled.
-- The nut: 3 for 10.00 and 1 for 1.00 the same day, the 10.00 one recorded last.
insert into public.inventory_movements (id, kind, moved_on, recorded_at, recorded_by, supplier_id, proof_kind, proof_number, photo_path, employee_id, cancelled_at, cancelled_by, cancel_reason)
  select v.id::uuid, 'Receipt', v.on_::date, v.at::timestamptz, current_setting('test.recorder')::uuid, '00000000-0000-4000-c5a0-000000000041',
    'Sales invoice', v.proof, format('movements/test/price-read-%s.jpg', v.proof), current_setting('test.employee')::uuid,
    case when v.cancelled then now() end, case when v.cancelled then current_setting('test.recorder')::uuid end, case when v.cancelled then 'Saved twice' end
  from (values
    ('00000000-0000-4000-c5a0-000000000051', '2026-11-02', '2026-11-02 09:00+08', 'SI-PR1', false),
    ('00000000-0000-4000-c5a0-000000000052', '2026-11-01', '2026-11-03 09:00+08', 'SI-PR2', false),
    ('00000000-0000-4000-c5a0-000000000053', '2026-11-03', '2026-11-03 10:00+08', 'SI-PR3', true),
    ('00000000-0000-4000-c5a0-000000000054', '2026-11-02', '2026-11-02 10:00+08', 'SI-PR4', false),
    ('00000000-0000-4000-c5a0-000000000055', '2026-11-02', '2026-11-02 09:30+08', 'SI-PR5', false)
  ) v(id, on_, at, proof, cancelled);
insert into public.inventory_movement_lines (id, movement_id, item_id, quantity, line_total) values
  (gen_random_uuid(), '00000000-0000-4000-c5a0-000000000051', '00000000-0000-4000-c5a0-000000000001', 4, 50),
  (gen_random_uuid(), '00000000-0000-4000-c5a0-000000000052', '00000000-0000-4000-c5a0-000000000001', 1, 99),
  (gen_random_uuid(), '00000000-0000-4000-c5a0-000000000053', '00000000-0000-4000-c5a0-000000000001', 1, 7),
  (gen_random_uuid(), '00000000-0000-4000-c5a0-000000000054', '00000000-0000-4000-c5a0-000000000002', 3, 10),
  (gen_random_uuid(), '00000000-0000-4000-c5a0-000000000055', '00000000-0000-4000-c5a0-000000000002', 1, 1);

select is((select unit_price from public.inventory_last_prices where item_id = '00000000-0000-4000-c5a0-000000000001'), 12.50,
  'the newest dated receipt gives the last price, and a cancelled one is skipped');
select is((select unit_price from public.inventory_last_prices where item_id = '00000000-0000-4000-c5a0-000000000002'), 3.33,
  'on the same day the one recorded last wins, half-up to the centavo');
select results_eq($$select receipts, spent, last from public.inventory_supplier_totals where supplier_id = '00000000-0000-4000-c5a0-000000000041'$$,
  $$values (4, 160.00::numeric, '2026-11-02'::date)$$, 'a supplier''s totals leave the cancelled receipt out');

select set_config('request.jwt.claims', json_build_object('sub', current_setting('test.recorder'), 'role', 'authenticated', 'aal', 'aal1')::text, true);
set local role authenticated;
select is((select count(*)::integer from public.inventory_last_prices), 0, 'without Inventory View no price is read');
reset role;

select * from finish();
rollback;
