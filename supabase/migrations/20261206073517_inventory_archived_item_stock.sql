-- INV-4: an archived item stays at 0 available stock, so no stock value leaves the totals. Archive checks it once;
-- this keeps it after: a return from job, cancelling a release or a return to supplier, and lowering or removing
-- a release line would otherwise put stock back on an archived item.
create function public.inventory_archived_item_stays_empty()
returns trigger language plpgsql set search_path = '' as $$
declare
  item text;
begin
  select concat_ws(' ', i.name, i.size) into item
  from public.inventory_items i join public.inventory_balances b on b.item_id = i.id
  where i.archived_at is not null and b.balance <> 0 and i.id in (
    select l.item_id from public.inventory_movement_lines l
      where tg_table_name = 'inventory_movements' and l.movement_id = (to_jsonb(new) ->> 'id')::uuid
    union select (to_jsonb(old) ->> 'item_id')::uuid
    union select (to_jsonb(new) ->> 'item_id')::uuid)
  limit 1;
  if found then
    raise exception using errcode = '23514',
      message = format('%s is archived, so its stock can''t change. Restore it first.', item);
  end if;
  return null;
end;
$$;
revoke execute on function public.inventory_archived_item_stays_empty from public, anon, authenticated;

create trigger inventory_line_archived_item after insert or update of item_id, quantity or delete on public.inventory_movement_lines
  for each row execute function public.inventory_archived_item_stays_empty();
create trigger inventory_cancel_archived_item after update of cancelled_at on public.inventory_movements
  for each row when (old.cancelled_at is distinct from new.cancelled_at)
  execute function public.inventory_archived_item_stays_empty();
