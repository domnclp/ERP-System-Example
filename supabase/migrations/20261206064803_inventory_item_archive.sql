-- INV-4, REC-1: Inventory Archive (the module's delete action) archives, restores and deletes items.
-- Inventory Edit no longer archives them.
revoke update (archived_at) on public.inventory_items from authenticated;

-- INV-4: an item is archived only at 0 available stock with no count waiting, so no stock value leaves the totals.
create function public.inventory_archive_item(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  stock numeric;
begin
  perform public.inventory_require('delete');
  perform 1 from public.inventory_items where id = p_item and archived_at is null for update;
  if not found then
    raise exception using errcode = '23514', message = 'This item is archived or gone. Refresh the page.';
  end if;
  select balance into stock from public.inventory_balances where item_id = p_item;
  if stock <> 0 then
    raise exception using errcode = '23514', message = format(
      'Archive needs 0 available stock. This item has %s %s. Release, return or write it off first.',
      trim_scale(stock), (select unit from public.inventory_items where id = p_item));
  end if;
  if exists (select from public.inventory_counts where item_id = p_item and state = 'waiting') then
    raise exception using errcode = '23514',
      message = 'This item has a count waiting for approval. Approve or refuse it on Waiting counts first.';
  end if;
  update public.inventory_items set archived_at = now() where id = p_item;
end;
$$;

create function public.inventory_restore_item(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.inventory_require('delete');
  update public.inventory_items set archived_at = null where id = p_item and archived_at is not null;
  if not found then
    raise exception using errcode = '23514', message = 'This item is already active or gone. Refresh the page.';
  end if;
end;
$$;

-- REC-1, adr/0003: an item on no movement line (cancelled ones included) and no count may be deleted.
-- A change-log mention keeps only text, so it doesn't count. Delete stays revoked; this deletes as trusted code.
create function public.inventory_delete_item(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.inventory_require('delete');
  perform 1 from public.inventory_items where id = p_item for update;
  if not found then
    raise exception using errcode = '23514', message = 'This item is already gone. Refresh the page.';
  end if;
  if exists (select from public.inventory_movement_lines where item_id = p_item)
    or exists (select from public.inventory_counts where item_id = p_item) then
    raise exception using errcode = '23514',
      message = 'This item is on a movement or a count, so it can''t be deleted. Archive it instead.';
  end if;
  delete from public.inventory_items where id = p_item;
end;
$$;

revoke execute on function public.inventory_archive_item, public.inventory_restore_item, public.inventory_delete_item from public, anon;
grant execute on function public.inventory_archive_item, public.inventory_restore_item, public.inventory_delete_item to authenticated;

-- INV-16: the Procurement Head starter role gets Inventory Archive.
insert into public.role_permissions (role_id, module, action)
  select id, 'inventory', 'delete' from public.roles where id = '00000000-0000-4000-a000-000000000016'
on conflict do nothing;
