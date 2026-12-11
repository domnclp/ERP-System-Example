-- INV-1, INV-20: the moving weighted average in the database too, so saving the Year-end list works out each unit cost
-- itself instead of trusting the caller. It follows `movingAverages` in lib/inventory.ts rule for rule; the Year-end
-- list tests pin both to the same answer.
create function public.inventory_average_at(p_item uuid, p_on date)
returns table (balance numeric, average numeric) language plpgsql stable set search_path = '' as $$
declare
  line record;
  after numeric;
  back record;
begin
  balance := 0;
  average := null;
  -- The lines not cancelled, in order: moved on, recorded at, line. Out kinds carry their minus sign.
  for line in
    select m.kind, m.linked_id, ml.line_total,
      case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -ml.quantity else ml.quantity end as quantity
    from public.inventory_movement_lines ml join public.inventory_movements m on m.id = ml.movement_id
    where ml.item_id = p_item and m.cancelled_at is null and m.moved_on <= p_on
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
-- It reads as the caller, through RLS, so Inventory View is enough.
revoke execute on function public.inventory_average_at from public, anon;
grant execute on function public.inventory_average_at to authenticated;

-- INV-20: as before, but the database works out each line from its own average at Dec 31 and stores that. The caller's
-- lines are what the page showed: each item with stock at Dec 31, its quantity, and its unit cost, which must match to
-- the centavo. Anything else means stock or a price changed since the page loaded.
create or replace function public.inventory_save_year_end_list(p_id uuid, p_year integer, p_lines jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  year_end date := make_date(p_year, 12, 31);
begin
  perform public.inventory_require('approve');
  if exists (select from public.inventory_year_end_lists where id = p_id) then return; end if;

  -- Every item, in the same order as the other write functions, so no movement or count lands while this runs.
  perform 1 from public.inventory_items i order by i.id for update;

  if exists (select from public.inventory_year_end_lists where year = p_year) then
    raise exception using errcode = '23514', message = format('The Year-end list for %s is already saved.', p_year);
  end if;
  if (select count(*) from public.inventory_year_end_counts where year = p_year) < 2 then
    raise exception using errcode = '23514', message = format('Send both stockrooms'' Year-end counts for %s first.', p_year);
  end if;
  if exists (select from public.inventory_counts k join public.inventory_year_end_counts y on y.id = k.year_end_count_id
      where y.year = p_year and k.state = 'waiting') then
    raise exception using errcode = '23514',
      message = 'A Year-end count difference is waiting for approval. Have it decided on Waiting counts, then save.';
  end if;

  -- The lines from the database's own averages first; a mismatch with the caller's then rolls them back.
  insert into public.inventory_year_end_lists (id, year, saved_by) values (p_id, p_year, auth.uid());
  insert into public.inventory_year_end_list_lines (list_id, stockroom, item_id, item, unit, quantity, unit_cost, total_cost)
    select p_id, c.stockroom, i.id, concat_ws(' ', i.name, nullif(i.size, '')), i.unit, a.balance, a.average,
      coalesce(round(a.balance * a.average, 2), 0)
    from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
    cross join lateral public.inventory_average_at(i.id, year_end) a
    where a.balance <> 0;

  if jsonb_typeof(p_lines) is distinct from 'array'
    or (select count(distinct x->>'item') from jsonb_array_elements(p_lines) x) <> jsonb_array_length(p_lines)
    or exists (
      select from (select * from public.inventory_year_end_list_lines where list_id = p_id) e
      full join (select (x->>'item')::uuid as item_id, (x->>'quantity')::numeric as quantity, (x->>'unit_cost')::numeric as unit_cost
        from jsonb_array_elements(p_lines) x) p on p.item_id = e.item_id
      where p.quantity is distinct from e.quantity or round(p.unit_cost, 2) is distinct from round(e.unit_cost, 2)
    ) then
    raise exception using errcode = '23514', message = 'Stock or a price changed while you looked. Refresh the page, then save.';
  end if;
end;
$$;
