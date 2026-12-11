-- INV-11: two loopholes in the count rules.
-- 1. The 2% tolerance covers all the count differences applied without approval
--    since the item's last receipt, release, return, write-off, opening balance or
--    approved count. Repeated counts can no longer take stock away 2% at a time.
-- 2. The person who counted can't approve or refuse their own count.

create or replace function public.inventory_save_count(p_id uuid, p_item uuid, p_counted numeric)
returns public.inventory_count_state language plpgsql security definer set search_path = '' as $$
declare
  room public.inventory_stockroom;
  before numeric;
  opening boolean;
  since timestamptz;
  earlier numeric;
  base numeric;
  diff numeric;
  outcome public.inventory_count_state;
  adjustment uuid;
begin
  perform public.inventory_require('create');
  select k.state into outcome from public.inventory_counts k where k.id = p_id;
  if found then return outcome; end if;
  if p_counted is null or p_counted < 0 or p_counted <> round(p_counted, 2) then
    raise exception using errcode = '23514', message = 'Enter the quantity on the shelf: 0 or more, with up to 2 decimals.';
  end if;
  -- Locks the item, so a movement or another count waits for this one.
  select c.stockroom into room from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
    where i.id = p_item and i.archived_at is null for update of i;
  if room is null then
    raise exception using errcode = '23514', message = 'This item is archived or unavailable. Refresh the page.';
  end if;
  if exists (select from public.inventory_counts k where k.item_id = p_item and k.state = 'waiting') then
    raise exception using errcode = '23514', message = 'This item has a count waiting for approval.';
  end if;

  select b.balance into before from public.inventory_balances b where b.item_id = p_item;
  opening := not exists (select from public.inventory_movement_lines l where l.item_id = p_item)
    and not exists (select from public.inventory_counts k where k.item_id = p_item);

  -- The last movement nobody had to approve is a count difference applied at once; anything else starts a new run.
  select max(m.recorded_at) into since from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    where l.item_id = p_item and not exists (
      select from public.inventory_counts k where k.movement_id = m.id and k.decided_by is null and m.reason = 'Count difference');
  select coalesce(sum(k.counted - k.balance), 0) into earlier from public.inventory_counts k
    join public.inventory_movements m on m.id = k.movement_id
    where k.item_id = p_item and k.state = 'applied' and k.decided_by is null and m.reason = 'Count difference'
      and (since is null or k.counted_at >= since);
  base := before - earlier;

  diff := p_counted - before;
  outcome := case when opening or diff = 0 or (base > 0 and abs(earlier + diff) <= base * 0.02) then 'applied' else 'waiting' end;

  if outcome = 'applied' and diff <> 0 then
    adjustment := gen_random_uuid();
    insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, reason)
      values (adjustment, 'Adjustment', room, (now() at time zone 'Asia/Manila')::date, auth.uid(),
        case when opening then 'Opening balance' else 'Count difference' end);
    insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
      values (gen_random_uuid(), adjustment, p_item, diff);
  end if;
  insert into public.inventory_counts (id, item_id, counted, balance, counted_by, state, movement_id)
    values (p_id, p_item, p_counted, before, auth.uid(), outcome, adjustment);
  return outcome;
end;
$$;

create or replace function public.inventory_decide_count(p_count uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item uuid;
  room public.inventory_stockroom;
  k record;
  adjustment uuid;
begin
  perform public.inventory_require('approve');
  -- The item first, in the same order as saving a count, then the count.
  select c.item_id into item from public.inventory_counts c where c.id = p_count;
  select cat.stockroom into room from public.inventory_items i join public.inventory_categories cat on cat.id = i.category_id
    where i.id = item for update of i;
  select c.counted, c.balance, c.counted_by into k from public.inventory_counts c where c.id = p_count and c.state = 'waiting' for update;
  if not found then
    raise exception using errcode = '23514', message = 'This count was already decided. Refresh the page.';
  end if;
  if k.counted_by = auth.uid() then
    raise exception using errcode = '23514', message = 'You counted this item, so someone else with Inventory Approve decides it.';
  end if;

  if p_approve then
    adjustment := gen_random_uuid();
    insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, reason)
      values (adjustment, 'Adjustment', room, (now() at time zone 'Asia/Manila')::date, auth.uid(), 'Count difference');
    insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
      values (gen_random_uuid(), adjustment, item, k.counted - k.balance);
  end if;
  update public.inventory_counts set state = case when p_approve then 'applied' else 'refused' end::public.inventory_count_state,
    decided_by = auth.uid(), decided_at = now(), movement_id = adjustment
    where id = p_count;
end;
$$;
