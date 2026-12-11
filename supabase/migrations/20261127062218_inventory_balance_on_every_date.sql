-- INV-2, INV-6: no balance goes below 0 on any date of the stock card, so a
-- backdated issue can't take stock that hadn't arrived yet.
create or replace function public.inventory_balance_not_below_zero()
returns trigger language plpgsql set search_path = '' as $$
declare
  item record;
  moved record;
  final numeric;
  lowest numeric;
begin
  -- Locks the item, so two writes can't both take its last stock.
  select i.name, i.unit into item from public.inventory_items i where i.id = new.item_id for update;
  select m.moved_on, case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then new.quantity else -new.quantity end as taken
    into moved from public.inventory_movements m where m.id = new.movement_id;
  -- The running balance in stock card order (INV-8), from this movement's date on.
  -- Same-time rows put stock coming in first.
  select min(run) filter (where x.moved_on >= moved.moved_on), sum(signed) into lowest, final from (
    select m.moved_on, s.signed,
      sum(s.signed) over (order by m.moved_on, m.recorded_at, s.signed desc rows unbounded preceding) as run
    from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    cross join lateral (select case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end as signed) s
    where l.item_id = new.item_id
  ) x;
  if final < 0 then
    raise exception using errcode = '23514', message = format('%s has a balance of %s %s. Lower the quantity.',
      item.name, trim_scale(final + moved.taken), item.unit);
  end if;
  if lowest < 0 then
    raise exception using errcode = '23514', message = format('%s has only %s %s on %s. Lower the quantity or change the date.',
      item.name, trim_scale(greatest(lowest + moved.taken, 0)), item.unit, to_char(moved.moved_on, 'Mon FMDD, YYYY'));
  end if;
  return null;
end;
$$;
revoke execute on function public.inventory_balance_not_below_zero from public, anon, authenticated;
