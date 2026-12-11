-- INV-14: each item's reorder level (none until set) and lead time in days.
-- Only Inventory Approve sets them, through the write function; no column grant.
alter table public.inventory_items
  add column reorder_level numeric(12, 2) check (reorder_level >= 0),
  add column lead_time_days smallint not null default 7 check (lead_time_days between 0 and 365);

create function public.inventory_set_reorder(p_item uuid, p_level numeric, p_lead_time smallint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.inventory_require('approve');
  update public.inventory_items set reorder_level = p_level, lead_time_days = p_lead_time
    where id = p_item and archived_at is null;
  if not found then
    raise exception using errcode = '23514', message = 'This item is archived or gone. Refresh the page.';
  end if;
end;
$$;
revoke execute on function public.inventory_set_reorder from public, anon;
grant execute on function public.inventory_set_reorder to authenticated;
