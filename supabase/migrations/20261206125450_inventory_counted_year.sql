-- INV-10: today in Manila. The Year-end count reads it from here, so a database test can set the date.
create function public.inventory_today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Manila')::date;
$$;
revoke execute on function public.inventory_today from public, anon, authenticated;

-- INV-10: as before, but only in December for that year, or in January for the year before. Sent in another month,
-- its adjustments would be dated a December 31 still to come.
create or replace function public.inventory_send_year_end_count(p_id uuid, p_stockroom public.inventory_stockroom, p_year integer, p_rows jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  today date := public.inventory_today();
  ending integer;
  year_end date;
  missing integer;
  later date;
  r jsonb;
begin
  perform public.inventory_require('create');
  if exists (select from public.inventory_year_end_counts where id = p_id) then return; end if;
  -- December sends the count for this year, January the count for the year before: yearEndYear in lib/year-end.ts.
  ending := case extract(month from today)
    when 12 then extract(year from today)::integer when 1 then extract(year from today)::integer - 1 end;
  if p_year is distinct from ending then
    raise exception using errcode = '23514',
      message = 'A Year-end count is sent in December, or in January for the year that just ended. Refresh the page.';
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

-- INV-10, INV-20: a sent Year-end count fixes its stockroom's stock up to Dec 31, until the list closes the year
-- (ADR 0008). No movement of its items dated on or before that Dec 31 is added, cancelled, moved across it, or has a
-- line added, removed, or its quantity or item changed. Count adjustments are the count's own, so they still land.
-- Prices, proof and photos stay changeable until the list is saved.
create function public.inventory_counted_year()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  movement uuid;
  kind text;
  dated date;
  items uuid[];
  counted record;
begin
  if tg_table_name = 'inventory_movements' then
    if (to_jsonb(old) ->> 'moved_on') is not distinct from (to_jsonb(new) ->> 'moved_on')
      and (to_jsonb(old) ->> 'cancelled_at') is not distinct from (to_jsonb(new) ->> 'cancelled_at') then return new; end if;
    movement := new.id;
    kind := new.kind;
    dated := least((to_jsonb(old) ->> 'moved_on')::date, (to_jsonb(new) ->> 'moved_on')::date);
    items := array(select l.item_id from public.inventory_movement_lines l where l.movement_id = movement);
  else
    if tg_op = 'UPDATE' and (to_jsonb(old) -> 'quantity') = (to_jsonb(new) -> 'quantity')
      and (to_jsonb(old) ->> 'item_id') = (to_jsonb(new) ->> 'item_id') then return new; end if;
    movement := coalesce((to_jsonb(new) ->> 'movement_id')::uuid, (to_jsonb(old) ->> 'movement_id')::uuid);
    select m.kind, m.moved_on into kind, dated from public.inventory_movements m where m.id = movement;
    items := array_remove(array[(to_jsonb(old) ->> 'item_id')::uuid, (to_jsonb(new) ->> 'item_id')::uuid], null);
  end if;
  if kind is distinct from 'Adjustment' then
    select y.stockroom, y.year into counted from public.inventory_year_end_counts y
      join public.inventory_categories c on c.stockroom = y.stockroom
      join public.inventory_items i on i.category_id = c.id
      where i.id = any(items) and dated <= make_date(y.year, 12, 31)
      order by y.year desc limit 1;
    if found then
      raise exception using errcode = '23514', message = format(
        'The %s stockroom''s Year-end count for %s is sent, so its stock up to Dec 31 is fixed. Date this in %s.',
        counted.stockroom, counted.year, counted.year + 1);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke execute on function public.inventory_counted_year from public, anon, authenticated;

create trigger inventory_movement_counted_year before update on public.inventory_movements
  for each row execute function public.inventory_counted_year();
create trigger inventory_line_counted_year before insert or update or delete on public.inventory_movement_lines
  for each row execute function public.inventory_counted_year();
