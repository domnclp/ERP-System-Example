-- INV-4: Inventory Edit fixes an item's unit and category too; name and size were already editable.
-- Item edits keep no change log (REC-4).
grant update (unit, category_id) on public.inventory_items to authenticated;

-- INV-4: the unit, or a category in the other stockroom, changes only until the item's first count that wasn't
-- refused and while it has no release that isn't cancelled. A unit change relabels quantities and never converts them.
-- Security definer so the check sees every count and release whatever the editor's other permissions.
create function public.inventory_item_unit_locked()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  counted timestamptz;
begin
  if new.unit = old.unit and (select stockroom from public.inventory_categories where id = new.category_id)
    = (select stockroom from public.inventory_categories where id = old.category_id) then
    return new;
  end if;
  select min(counted_at) into counted from public.inventory_counts where item_id = old.id and state <> 'refused';
  if counted is not null then
    raise exception using errcode = '23514', message = format('The unit and stockroom can''t change: this item was counted on %s.',
      to_char(counted at time zone 'Asia/Manila', 'Mon FMDD, YYYY'));
  end if;
  if exists (select from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    where l.item_id = old.id and m.kind = 'Release' and m.cancelled_at is null) then
    raise exception using errcode = '23514', message = 'The unit and stockroom can''t change: this item was released.';
  end if;
  return new;
end;
$$;
revoke execute on function public.inventory_item_unit_locked from public, anon, authenticated;
create trigger inventory_item_unit_locked before update of unit, category_id on public.inventory_items
  for each row when (old.unit is distinct from new.unit or old.category_id is distinct from new.category_id)
  execute function public.inventory_item_unit_locked();
