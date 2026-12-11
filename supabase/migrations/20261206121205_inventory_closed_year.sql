-- INV-20, ADR 0008: saving a Year-end list closes its year. No movement dated on or before the latest list's
-- Dec 31 is added, changed or cancelled, and no line of one is added, changed or removed, whoever asks.
-- It reads the lists past RLS, so it holds for every caller.
create function public.inventory_closed_year()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  closed integer := (select max(year) from public.inventory_year_end_lists);
  dated date;
begin
  if closed is not null then
    -- A movement's old or new date; a line's movement's date.
    if tg_table_name = 'inventory_movements' then
      dated := least((to_jsonb(old) ->> 'moved_on')::date, (to_jsonb(new) ->> 'moved_on')::date);
    else
      select min(m.moved_on) into dated from public.inventory_movements m
        where m.id in ((to_jsonb(old) ->> 'movement_id')::uuid, (to_jsonb(new) ->> 'movement_id')::uuid);
    end if;
    if dated <= make_date(closed, 12, 31) then
      raise exception using errcode = '23514', message = format(
        'Movements up to Dec 31, %s are closed: that year''s Year-end list is saved. Date the correction in %s.', closed, closed + 1);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke execute on function public.inventory_closed_year from public, anon, authenticated;

create trigger inventory_movement_closed_year before insert or update on public.inventory_movements
  for each row execute function public.inventory_closed_year();
create trigger inventory_line_closed_year before insert or update or delete on public.inventory_movement_lines
  for each row execute function public.inventory_closed_year();

-- INV-1, INV-20: as before, but each item starts from the latest saved Year-end list before p_on: its quantity and
-- unit cost at Dec 31, or nothing when it had no stock then. Only lines dated after that Dec 31 are replayed. A return
-- to supplier still finds its receipt's price in a closed year. `movingAverages` in lib/inventory.ts does the same.
create or replace function public.inventory_average_at(p_item uuid, p_on date)
returns table (balance numeric, average numeric) language plpgsql stable set search_path = '' as $$
declare
  line record;
  after numeric;
  back record;
  closed date;
begin
  select make_date(y.year, 12, 31), l.quantity, l.unit_cost into closed, balance, average
    from public.inventory_year_end_lists y
    left join public.inventory_year_end_list_lines l on l.list_id = y.id and l.item_id = p_item
    where make_date(y.year, 12, 31) < p_on order by y.year desc limit 1;
  balance := coalesce(balance, 0);
  -- The lines not cancelled, in order: moved on, recorded at, line. Out kinds carry their minus sign.
  for line in
    select m.kind, m.linked_id, ml.line_total,
      case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -ml.quantity else ml.quantity end as quantity
    from public.inventory_movement_lines ml join public.inventory_movements m on m.id = ml.movement_id
    where ml.item_id = p_item and m.cancelled_at is null and m.moved_on <= p_on and (closed is null or m.moved_on > closed)
    order by m.moved_on, m.recorded_at, ml.id
  loop
    after := balance + line.quantity;
    -- A priced receipt, or an opening balance with a unit cost (INV-12), works the average out again.
    if line.kind in ('Receipt', 'Adjustment') and line.line_total is not null then
      average := case when average is null then line.line_total / line.quantity else (average * balance + line.line_total) / after end;
    -- A return to supplier goes out at its receipt's unit price for the item (INV-7), never below 0.
    elsif line.kind = 'Return to supplier' and average is not null and after > 0 then
      select sum(r.line_total) as spent, sum(r.quantity) as quantity into back
        from public.inventory_movement_lines r join public.inventory_movements rm on rm.id = r.movement_id
        where r.movement_id = line.linked_id and r.item_id = p_item and r.line_total is not null and rm.cancelled_at is null;
      if back.quantity is not null then
        average := greatest(0, (average * balance + back.spent / back.quantity * line.quantity) / after);
      end if;
    end if;
    balance := after;
    if balance <= 0 then average := null; end if;
  end loop;
  return next;
end;
$$;
