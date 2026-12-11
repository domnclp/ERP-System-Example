-- INV-12: the opening unit cost. It's the line total on the opening balance's own adjustment line, so it enters the
-- moving weighted average like a receipt (INV-1). Inventory Edit types it while the item has no receipt that isn't
-- cancelled; after that it's fixed.

-- Any other adjustment line has no price, and an opening balance's price can't change once a receipt is there.
create function public.inventory_priced_adjustment()
returns trigger language plpgsql set search_path = '' as $$
declare
  reason text;
begin
  if new.line_total is null then return new; end if;
  select m.reason into reason from public.inventory_movements m where m.id = new.movement_id and m.kind = 'Adjustment';
  if not found then return new; end if;
  if reason is distinct from 'Opening balance' then
    raise exception using errcode = '23514', message = 'Only an opening balance takes a unit cost.';
  end if;
  if exists (select from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
      where l.item_id = new.item_id and m.kind = 'Receipt' and m.cancelled_at is null) then
    raise exception using errcode = '23514', message = 'The opening unit cost is fixed once the item has a receipt.';
  end if;
  return new;
end;
$$;
create trigger inventory_priced_adjustment before insert or update of line_total, item_id on public.inventory_movement_lines
  for each row execute function public.inventory_priced_adjustment();

-- INV-12: sets or changes an item's opening unit cost. The line total is the unit cost times the opening quantity,
-- half-up to the centavo.
create function public.inventory_set_opening_cost(p_item uuid, p_unit_cost numeric)
returns void language plpgsql security definer set search_path = '' as $$
declare
  line uuid;
  opening numeric;
begin
  perform public.inventory_require('edit');
  if p_unit_cost is null or p_unit_cost < 0 or p_unit_cost <> round(p_unit_cost, 2) then
    raise exception using errcode = '23514', message = 'Enter the unit cost in pesos and centavos: 0 or more.';
  end if;
  -- Locks the item, like the other write functions, so a receipt waits for this one.
  perform 1 from public.inventory_items where id = p_item and archived_at is null for update;
  if not found then
    raise exception using errcode = '23514', message = 'This item is archived or unavailable. Refresh the page.';
  end if;
  select l.id, l.quantity into line, opening from public.inventory_movement_lines l
    join public.inventory_movements m on m.id = l.movement_id
    where l.item_id = p_item and m.kind = 'Adjustment' and m.reason = 'Opening balance' and m.cancelled_at is null;
  if line is null then
    raise exception using errcode = '23514', message = 'This item has no opening balance. Refresh the page.';
  end if;
  update public.inventory_movement_lines set line_total = round(p_unit_cost * opening, 2) where id = line;
end;
$$;
revoke execute on function public.inventory_set_opening_cost from public, anon;
grant execute on function public.inventory_set_opening_cost to authenticated;
