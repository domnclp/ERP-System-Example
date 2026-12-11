-- INV-10, INV-11, INV-12: blind counts, count differences and opening balances.
-- An adjustment keeps its reason; the stock card shows it.
alter table public.inventory_movements
  add column reason text check (char_length(btrim(reason)) between 1 and 200),
  add constraint inventory_adjustment_reason check (kind <> 'Adjustment' or reason is not null);

create type public.inventory_count_state as enum ('applied', 'waiting', 'refused');

-- balance is the item's balance when it was counted. movement_id is the adjustment the count made.
create table public.inventory_counts (
  id uuid primary key,
  item_id uuid not null references public.inventory_items(id),
  counted numeric(12, 2) not null check (counted >= 0),
  balance numeric(12, 2) not null,
  counted_by uuid not null references auth.users(id),
  counted_at timestamptz not null default now(),
  state public.inventory_count_state not null,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  movement_id uuid unique references public.inventory_movements(id)
);
create index inventory_counts_item on public.inventory_counts (item_id, counted_at desc);
-- INV-11: one difference waits per item, so an approval never adds the same difference twice.
create unique index inventory_counts_one_waiting on public.inventory_counts (item_id) where state = 'waiting';

alter table public.inventory_counts enable row level security;
revoke all on public.inventory_counts from public, anon, authenticated;
grant select on public.inventory_counts to authenticated;
create policy inventory_counts_view on public.inventory_counts for select to authenticated
  using ((select public.has_permission('inventory', 'view')));

-- INV-10: what the count list needs, without the balance. A count's own
-- adjustment isn't a movement since the count.
create view public.inventory_count_status with (security_invoker = true) as
  select i.id as item_id, (c.counted_at at time zone 'Asia/Manila')::date as last_counted_on, c.state as last_state,
    exists (
      select from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
      where l.item_id = i.id and (c.counted_at is null or m.recorded_at > c.counted_at)
        and not exists (select from public.inventory_counts k where k.movement_id = m.id)
    ) as moved_since_count
  from public.inventory_items i
  left join lateral (
    select k.counted_at, k.state from public.inventory_counts k where k.item_id = i.id order by k.counted_at desc limit 1
  ) c on true;
revoke all on public.inventory_count_status from public, anon, authenticated;
grant select on public.inventory_count_status to authenticated;

-- INV-10, INV-11, INV-12: saves a blind count and compares it with the balance.
-- Within 2% of the balance (none at a balance of 0) the adjustment is made at
-- once. A bigger difference waits. An item with no movements and no counts
-- takes the count as its opening balance. Returns the count's state.
create function public.inventory_save_count(p_id uuid, p_item uuid, p_counted numeric)
returns public.inventory_count_state language plpgsql security definer set search_path = '' as $$
declare
  room public.inventory_stockroom;
  before numeric;
  opening boolean;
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
  diff := p_counted - before;
  outcome := case when opening or diff = 0 or (before > 0 and abs(diff) <= before * 0.02) then 'applied' else 'waiting' end;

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

-- INV-11: Inventory Approve approves a waiting difference (the adjustment is
-- made today) or refuses it (no adjustment; the item goes back on the count list).
create function public.inventory_decide_count(p_count uuid, p_approve boolean)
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
  select c.counted, c.balance into k from public.inventory_counts c where c.id = p_count and c.state = 'waiting' for update;
  if not found then
    raise exception using errcode = '23514', message = 'This count was already decided. Refresh the page.';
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

-- INV-8: the stock card adds each adjustment's reason.
drop function public.inventory_stock_card(uuid);
create function public.inventory_stock_card(p_item uuid)
returns table (
  line_id uuid, movement_id uuid, kind public.inventory_movement_kind, moved_on date, recorded_at timestamptz,
  quantity numeric, line_total numeric, supplier text, proof_kind public.inventory_proof_kind,
  proof_number text, photo_path text, recorded_by text, employee text, job_order_number text, reason text
)
language sql stable security definer set search_path = '' as $$
  select l.id, m.id, m.kind, m.moved_on, m.recorded_at,
    case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end,
    l.line_total, s.name, m.proof_kind, m.proof_number, m.photo_path, a.display_name,
    e.first_name || ' ' || e.last_name, m.job_order_number, m.reason
  from public.inventory_movement_lines l
  join public.inventory_movements m on m.id = l.movement_id
  left join public.inventory_suppliers s on s.id = m.supplier_id
  left join public.admin_accounts a on a.user_id = m.recorded_by
  left join public.employees e on e.id = m.employee_id
  where l.item_id = p_item and public.has_permission('inventory', 'view');
$$;

revoke execute on function public.inventory_save_count, public.inventory_decide_count, public.inventory_stock_card from public, anon;
grant execute on function public.inventory_save_count, public.inventory_decide_count, public.inventory_stock_card to authenticated;
