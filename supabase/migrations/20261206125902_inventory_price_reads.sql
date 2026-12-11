-- INV-5, INV-13: two reads the database sums up, so Receive Items and the supplier list don't read every receipt line
-- ever saved. Both read as the caller, through RLS. Cancelled receipts count for nothing (INV-9).

-- Each item's unit price on its newest priced receipt line (by date, then when recorded), half-up to the centavo,
-- for the hint on Receive Items.
create view public.inventory_last_prices with (security_invoker = true) as
  select distinct on (l.item_id) l.item_id, round(l.line_total / l.quantity, 2) as unit_price
  from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
  where m.kind = 'Receipt' and m.cancelled_at is null and l.line_total is not null
  order by l.item_id, m.moved_on desc, m.recorded_at desc, l.id desc;
revoke all on public.inventory_last_prices from public, anon, authenticated;
grant select on public.inventory_last_prices to authenticated;

-- Each supplier's receipts, total spent and last receipt date, over all months.
create view public.inventory_supplier_totals with (security_invoker = true) as
  select m.supplier_id, count(distinct m.id)::integer as receipts, round(coalesce(sum(l.line_total), 0), 2) as spent, max(m.moved_on) as last
  from public.inventory_movements m join public.inventory_movement_lines l on l.movement_id = m.id
  where m.kind = 'Receipt' and m.cancelled_at is null
  group by m.supplier_id;
revoke all on public.inventory_supplier_totals from public, anon, authenticated;
grant select on public.inventory_supplier_totals to authenticated;
