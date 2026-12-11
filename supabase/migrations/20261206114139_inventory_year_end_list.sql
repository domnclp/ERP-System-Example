-- INV-20: the Year-end list. Saved once both stockrooms' Year-end counts are sent with nothing waiting,
-- it holds each item with stock at December 31 at its moving weighted average then, and never changes.
create table public.inventory_year_end_lists (
  id uuid primary key,
  year integer not null unique check (year between 2020 and 2100),
  saved_by uuid not null references auth.users(id),
  saved_at timestamptz not null default now()
);

-- The item's name, size and unit are copied, so a later item edit (INV-4) leaves the filed list as it was.
create table public.inventory_year_end_list_lines (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.inventory_year_end_lists(id),
  stockroom public.inventory_stockroom not null,
  item_id uuid not null references public.inventory_items(id),
  item text not null,
  unit text not null,
  quantity numeric(12, 2) not null check (quantity > 0),
  -- The average isn't rounded (INV-1). Blank when the stock has no cost.
  unit_cost numeric check (unit_cost >= 0),
  total_cost numeric(14, 2) not null check (total_cost >= 0),
  unique (list_id, item_id)
);
create index on public.inventory_year_end_list_lines (item_id);

alter table public.inventory_year_end_lists enable row level security;
alter table public.inventory_year_end_list_lines enable row level security;
revoke all on public.inventory_year_end_lists, public.inventory_year_end_list_lines from public, anon, authenticated;
grant select on public.inventory_year_end_lists, public.inventory_year_end_list_lines to authenticated;
create policy inventory_year_end_lists_view on public.inventory_year_end_lists for select to authenticated
  using ((select public.has_permission('inventory', 'view')));
create policy inventory_year_end_list_lines_view on public.inventory_year_end_list_lines for select to authenticated
  using ((select public.has_permission('inventory', 'view')));

-- INV-20: a saved list never changes, whoever asks.
create function public.inventory_year_end_list_unchanged()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '42501', message = 'A saved Year-end list never changes.';
end;
$$;
create trigger inventory_year_end_lists_unchanged before update or delete on public.inventory_year_end_lists
  for each row execute function public.inventory_year_end_list_unchanged();
create trigger inventory_year_end_list_lines_unchanged before update or delete on public.inventory_year_end_list_lines
  for each row execute function public.inventory_year_end_list_unchanged();
create trigger inventory_year_end_lists_no_truncate before truncate on public.inventory_year_end_lists
  for each statement execute function public.inventory_year_end_list_unchanged();
create trigger inventory_year_end_list_lines_no_truncate before truncate on public.inventory_year_end_list_lines
  for each statement execute function public.inventory_year_end_list_unchanged();

-- INV-20: saves p_year's list. p_lines: [{ item, quantity, unit_cost }], each item with stock at Dec 31, unit_cost
-- null for stock with no cost. The app works out the averages (lib/year-end.ts); this checks Inventory Approve,
-- both Year-end counts sent with nothing waiting, and that the items and quantities are the stock at Dec 31.
-- It copies the stockroom, name and unit, and works out each total half-up to the centavo. Sending the same
-- p_id again changes nothing.
create function public.inventory_save_year_end_list(p_id uuid, p_year integer, p_lines jsonb)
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

  if jsonb_typeof(p_lines) is distinct from 'array'
    or (select count(distinct x->>'item') from jsonb_array_elements(p_lines) x) <> jsonb_array_length(p_lines)
    or exists (
      -- Each item with stock at Dec 31 once, at that quantity, and no other.
      select from (
        select l.item_id, sum(case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end) as quantity
        from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
        where m.cancelled_at is null and m.moved_on <= year_end
        group by l.item_id having sum(case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end) <> 0
      ) s full join (select (x->>'item')::uuid as item_id, (x->>'quantity')::numeric as quantity from jsonb_array_elements(p_lines) x) p
        on p.item_id = s.item_id
      where p.quantity is distinct from s.quantity
    )
    or exists (select from jsonb_array_elements(p_lines) x where (x->>'unit_cost')::numeric < 0) then
    raise exception using errcode = '23514', message = 'Stock changed while you looked. Refresh the page, then save.';
  end if;

  insert into public.inventory_year_end_lists (id, year, saved_by) values (p_id, p_year, auth.uid());
  insert into public.inventory_year_end_list_lines (list_id, stockroom, item_id, item, unit, quantity, unit_cost, total_cost)
    select p_id, c.stockroom, i.id, concat_ws(' ', i.name, nullif(i.size, '')), i.unit, (x->>'quantity')::numeric, (x->>'unit_cost')::numeric,
      coalesce(round((x->>'quantity')::numeric * (x->>'unit_cost')::numeric, 2), 0)
    from jsonb_array_elements(p_lines) x
    join public.inventory_items i on i.id = (x->>'item')::uuid
    join public.inventory_categories c on c.id = i.category_id;
end;
$$;
revoke execute on function public.inventory_save_year_end_list from public, anon;
grant execute on function public.inventory_save_year_end_list to authenticated;
