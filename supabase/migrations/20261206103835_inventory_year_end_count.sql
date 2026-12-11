-- INV-10: the Year-end count. It counts every active item in a stockroom as of December 31 of a year.
-- One per stockroom per year. Each item's count is an ordinary count (INV-11 decides its difference),
-- with its adjustment dated December 31.
create table public.inventory_year_end_counts (
  id uuid primary key,
  stockroom public.inventory_stockroom not null,
  year integer not null check (year between 2026 and 2100),
  counted_by uuid not null references auth.users(id),
  counted_at timestamptz not null default now(),
  unique (stockroom, year)
);
alter table public.inventory_year_end_counts enable row level security;
revoke all on public.inventory_year_end_counts from public, anon, authenticated;
grant select on public.inventory_year_end_counts to authenticated;
create policy inventory_year_end_counts_view on public.inventory_year_end_counts for select to authenticated
  using ((select public.has_permission('inventory', 'view')));

alter table public.inventory_counts add column year_end_count_id uuid references public.inventory_year_end_counts(id);

-- INV-10, INV-11, INV-12: one item's count, with its adjustment dated p_on. The callers check access.
-- The body is inventory_save_count's, unchanged but for the date and the year-end mark.
create function public.inventory_count_item(p_id uuid, p_item uuid, p_counted numeric, p_on date, p_year_end uuid)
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
  opening := not exists (select from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
      where l.item_id = p_item and m.cancelled_at is null)
    and not exists (select from public.inventory_counts k where k.item_id = p_item);

  -- The last movement nobody had to approve is a count difference applied at once; anything else starts a new run.
  select max(m.recorded_at) into since from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    where l.item_id = p_item and m.cancelled_at is null and not exists (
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
      values (adjustment, 'Adjustment', room, p_on, auth.uid(),
        case when opening then 'Opening balance' else 'Count difference' end);
    insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
      values (gen_random_uuid(), adjustment, p_item, diff);
  end if;
  insert into public.inventory_counts (id, item_id, counted, balance, counted_by, state, movement_id, year_end_count_id)
    values (p_id, p_item, p_counted, before, auth.uid(), outcome, adjustment, p_year_end);
  return outcome;
end;
$$;
revoke execute on function public.inventory_count_item from public, anon, authenticated;

create or replace function public.inventory_save_count(p_id uuid, p_item uuid, p_counted numeric)
returns public.inventory_count_state language plpgsql security definer set search_path = '' as $$
begin
  perform public.inventory_require('create');
  return public.inventory_count_item(p_id, p_item, p_counted, (now() at time zone 'Asia/Manila')::date, null);
end;
$$;

-- INV-10: sends a stockroom's Year-end count for p_year in one go. p_rows: [{ id, item, counted }], one per
-- active item in the stockroom. Refused while an item has no number, a movement in the stockroom is dated
-- after December 31 or an item there has a count waiting. Sending the same p_id again changes nothing.
create function public.inventory_send_year_end_count(p_id uuid, p_stockroom public.inventory_stockroom, p_year integer, p_rows jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  this_year integer := extract(year from (now() at time zone 'Asia/Manila'))::integer;
  year_end date;
  missing integer;
  later date;
  r jsonb;
begin
  perform public.inventory_require('create');
  if exists (select from public.inventory_year_end_counts where id = p_id) then return; end if;
  if p_year is null or p_year not between this_year - 1 and this_year then
    raise exception using errcode = '23514', message = 'A Year-end count is for the year that''s ending. Refresh the page.';
  end if;
  year_end := make_date(p_year, 12, 31);

  -- Locks the stockroom's items in one order, like the other write functions, so no movement or count
  -- lands while this one is checked and saved.
  perform 1 from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
    where c.stockroom = p_stockroom order by i.id for update of i;

  if exists (select from public.inventory_year_end_counts where stockroom = p_stockroom and year = p_year) then
    raise exception using errcode = '23514', message = format('The %s stockroom already has a Year-end count for %s.', p_stockroom, p_year);
  end if;
  if exists (
    select from public.inventory_counts k join public.inventory_items i on i.id = k.item_id
    join public.inventory_categories c on c.id = i.category_id
    where c.stockroom = p_stockroom and k.state = 'waiting'
  ) then
    raise exception using errcode = '23514',
      message = 'An item in this stockroom has a count waiting for approval. Have it decided on Waiting counts, then send.';
  end if;
  select min(m.moved_on) into later from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    join public.inventory_items i on i.id = l.item_id join public.inventory_categories c on c.id = i.category_id
    where c.stockroom = p_stockroom and m.cancelled_at is null and m.moved_on > year_end;
  if later is not null then
    raise exception using errcode = '23514', message = format(
      'A movement in this stockroom is dated %s, after Dec 31, %s. The count must come first: change that movement''s date or cancel it, then send.',
      to_char(later, 'Mon FMDD, YYYY'), p_year);
  end if;

  if jsonb_typeof(p_rows) <> 'array'
    or (select count(distinct x->>'item') from jsonb_array_elements(p_rows) x) <> jsonb_array_length(p_rows)
    or exists (
      select from jsonb_array_elements(p_rows) x where not exists (
        select from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
        where i.id::text = x->>'item' and c.stockroom = p_stockroom and i.archived_at is null)
    ) then
    raise exception using errcode = '23514', message = 'An item changed while you counted. Refresh the page.';
  end if;
  select count(*) into missing from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
    where c.stockroom = p_stockroom and i.archived_at is null
      and not exists (select from jsonb_array_elements(p_rows) x where x->>'item' = i.id::text);
  if missing > 0 then
    raise exception using errcode = '23514', message = format('%s still %s a number. Refresh the page to see every item, count it, then send.',
      case when missing = 1 then '1 item' else missing || ' items' end, case when missing = 1 then 'needs' else 'need' end);
  end if;

  insert into public.inventory_year_end_counts (id, stockroom, year, counted_by) values (p_id, p_stockroom, p_year, auth.uid());
  for r in select * from jsonb_array_elements(p_rows) loop
    perform public.inventory_count_item((r->>'id')::uuid, (r->>'item')::uuid, (r->>'counted')::numeric, year_end, p_id);
  end loop;
end;
$$;
revoke execute on function public.inventory_send_year_end_count from public, anon;
grant execute on function public.inventory_send_year_end_count to authenticated;

-- INV-11: approving a Year-end count's difference dates the adjustment December 31 of its year, like the count.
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
  select c.counted, c.balance, c.counted_by, y.year into k from public.inventory_counts c
    left join public.inventory_year_end_counts y on y.id = c.year_end_count_id
    where c.id = p_count and c.state = 'waiting' for update of c;
  if not found then
    raise exception using errcode = '23514', message = 'This count was already decided. Refresh the page.';
  end if;
  if k.counted_by = auth.uid() then
    raise exception using errcode = '23514', message = 'You counted this item, so someone else with Inventory Approve decides it.';
  end if;

  if p_approve then
    adjustment := gen_random_uuid();
    insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, reason)
      values (adjustment, 'Adjustment', room,
        coalesce(make_date(k.year, 12, 31), (now() at time zone 'Asia/Manila')::date), auth.uid(), 'Count difference');
    insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
      values (gen_random_uuid(), adjustment, item, k.counted - k.balance);
  end if;
  update public.inventory_counts set state = case when p_approve then 'applied' else 'refused' end::public.inventory_count_state,
    decided_by = auth.uid(), decided_at = now(), movement_id = adjustment
    where id = p_count;
end;
$$;
