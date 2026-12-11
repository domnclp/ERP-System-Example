-- INV-9: Inventory Edit moves a receipt or release line to another item, or removes a wrong line while another
-- line stays. A line is never added. The change log keeps the old item's name and size, and a removed line's
-- item, quantity and price.

-- A removed line leaves its earlier change log entries behind, so the log keeps a line's id without a reference.
alter table public.inventory_changes drop constraint inventory_changes_line_id_fkey;

-- The count lock covers a line's item and removing a line too. A line whose item changes is checked against
-- counts of both the old and the new item.
create or replace function public.inventory_unchanged_after_count()
returns trigger language plpgsql set search_path = '' as $$
declare
  movement uuid := coalesce((to_jsonb(old) ->> 'movement_id')::uuid, old.id);
  line boolean := tg_table_name = 'inventory_movement_lines';
  counted record;
begin
  select concat_ws(' ', i.name, i.size) as name, k.counted_at into counted
  from public.inventory_movements m
  join public.inventory_counts k on k.state <> 'refused' and k.counted_at > m.recorded_at
  join public.inventory_items i on i.id = k.item_id
  where m.id = movement and case when line
    then k.item_id in ((to_jsonb(old) ->> 'item_id')::uuid, (to_jsonb(new) ->> 'item_id')::uuid)
    else k.item_id in (select l.item_id from public.inventory_movement_lines l where l.movement_id = movement) end
  order by k.counted_at limit 1;
  if found then
    raise exception using errcode = '23514', message = format(
      'This movement is locked: %s was counted on %s. A count fixes a wrong quantity.',
      counted.name, to_char(counted.counted_at at time zone 'Asia/Manila', 'Mon FMDD, YYYY'));
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger inventory_line_removed_after_count before delete on public.inventory_movement_lines
  for each row execute function public.inventory_unchanged_after_count();

-- A line whose item changes saves the old item's name and size, so the log reads after the item is deleted.
-- A removed line is logged on its movement with its item, quantity and price.
create or replace function public.inventory_log_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  changed jsonb;
begin
  if tg_op = 'DELETE' then
    insert into public.inventory_changes (movement_id, line_id, old, changed_by)
      select old.movement_id, null, jsonb_build_object('removed', jsonb_build_object('item', concat_ws(' ', i.name, i.size),
        'quantity', old.quantity, 'unit', i.unit, 'line_total', old.line_total)), auth.uid()
      from public.inventory_items i where i.id = old.item_id;
    return null;
  end if;
  select jsonb_object_agg(o.key, o.value) into changed
    from jsonb_each(to_jsonb(old)) o where to_jsonb(new) -> o.key is distinct from o.value;
  if changed ? 'item_id' and tg_table_name = 'inventory_movement_lines' then
    changed := changed || jsonb_build_object('item',
      (select concat_ws(' ', i.name, i.size) from public.inventory_items i where i.id = (changed ->> 'item_id')::uuid));
  end if;
  if changed is not null then
    insert into public.inventory_changes (movement_id, line_id, old, changed_by)
      values (coalesce((to_jsonb(old) ->> 'movement_id')::uuid, old.id),
        case when tg_table_name = 'inventory_movement_lines' then old.id end, changed, auth.uid());
  end if;
  return null;
end;
$$;
create trigger inventory_line_log_removal after delete on public.inventory_movement_lines
  for each row execute function public.inventory_log_change();

-- INV-2, INV-7: a line's old item, after the line moves to another item or is removed, keeps its returns
-- linked and its balance at 0 or more on every date.
create function public.inventory_line_leaves_item()
returns trigger language plpgsql set search_path = '' as $$
declare
  item text;
  source public.inventory_movement_kind;
  low date;
begin
  select concat_ws(' ', i.name, i.size) into item from public.inventory_items i where i.id = old.item_id;
  select kind into source from public.inventory_movements where id = old.movement_id;
  if exists (select from public.inventory_movement_lines l join public.inventory_movements r on r.id = l.movement_id
    where r.linked_id = old.movement_id and r.cancelled_at is null and l.item_id = old.item_id) then
    raise exception using errcode = '23514', message = format('Some %s already came back on this %s. Cancel the return first.',
      item, lower(source::text));
  end if;
  select x.moved_on into low from (
    select m.moved_on,
      sum(s.signed) over (order by m.moved_on, m.recorded_at, s.signed desc rows unbounded preceding) as run
    from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    cross join lateral (select case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end as signed) s
    where l.item_id = old.item_id and m.cancelled_at is null
  ) x where x.run < 0 order by x.moved_on limit 1;
  if found then
    raise exception using errcode = '23514', message = format('%s leaves %s below 0 on %s. Change or cancel what took that stock first.',
      case when tg_op = 'DELETE' then 'Removing this line' else 'Changing this item' end, item, to_char(low, 'Mon FMDD, YYYY'));
  end if;
  return null;
end;
$$;
create trigger inventory_line_item_changed after update of item_id on public.inventory_movement_lines
  for each row when (old.item_id is distinct from new.item_id) execute function public.inventory_line_leaves_item();
create trigger inventory_line_removed after delete on public.inventory_movement_lines
  for each row execute function public.inventory_line_leaves_item();
revoke execute on function public.inventory_line_leaves_item from public, anon, authenticated;

-- INV-9: p_lines: [{ id, quantity, total, item, remove }]. A receipt line takes any active item; a release line
-- an active item in the release's stockroom. A line is removed only while another stays.
create or replace function public.inventory_change_movement(
  p_id uuid, p_date date, p_employee uuid, p_job_order text, p_proof_number text, p_photo text, p_lines jsonb,
  p_supplier uuid default null, p_proof_kind public.inventory_proof_kind default null,
  p_delivered_by uuid default null, p_delivered_by_name text default null, p_reason text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m record;
  l record;
  receipt boolean;
  employee uuid;
  job text;
  proof text;
  new_supplier uuid;
  new_proof_kind public.inventory_proof_kind;
  rider uuid;
  outside text;
  why text;
  was uuid;
  target uuid;
begin
  perform public.inventory_require('edit');
  -- Locks the movement's items and the items its lines move to in one order, like the other write functions,
  -- before reading the movement, so a cancel at the same time is seen.
  perform 1 from public.inventory_items
    where id in (select item_id from public.inventory_movement_lines where movement_id = p_id
      union select x.item from jsonb_to_recordset(coalesce(p_lines, '[]')) as x(item uuid))
    order by id for update;
  select * into m from public.inventory_movements where id = p_id;
  if not found then
    raise exception using errcode = '23514', message = 'This movement is unavailable. Refresh the page.';
  end if;
  if m.cancelled_at is not null then
    raise exception using errcode = '23514', message = 'This movement was cancelled, so it can''t be changed.';
  end if;
  if exists (select from public.inventory_counts where movement_id = p_id) then
    raise exception using errcode = '23514', message = 'A count made this adjustment, so it can''t be changed.';
  end if;
  receipt := m.kind = 'Receipt';

  if p_date is null or p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Enter a date on or before today.';
  end if;
  employee := case when m.kind in ('Receipt', 'Release') then p_employee end;
  if employee is distinct from m.employee_id
    and not exists (select from public.employees where id = employee and archived_at is null and status <> 'separated') then
    raise exception using errcode = '23514', message = 'Choose an active employee.';
  end if;
  job := case when m.kind = 'Release' and m.stockroom = 'Materials' then nullif(btrim(p_job_order), '') end;
  if m.kind = 'Release' and m.stockroom = 'Materials' and job is null then
    raise exception using errcode = '23514', message = 'Enter the job order number.';
  end if;
  new_supplier := case when receipt then p_supplier end;
  if new_supplier is distinct from m.supplier_id
    and not exists (select from public.inventory_suppliers where id = new_supplier and archived_at is null) then
    raise exception using errcode = '23514', message = 'Choose an active supplier.';
  end if;
  new_proof_kind := case when receipt then p_proof_kind end;
  if receipt and new_proof_kind is null then
    raise exception using errcode = '23514', message = 'Choose the proof of purchase.';
  end if;
  proof := case when receipt then nullif(btrim(p_proof_number), '') end;
  if receipt and proof is null then
    raise exception using errcode = '23514', message = 'Enter the proof of purchase number.';
  end if;
  rider := case when receipt then p_delivered_by end;
  outside := case when receipt then nullif(btrim(p_delivered_by_name), '') end;
  if rider is not null and outside is not null then
    raise exception using errcode = '23514', message = 'Choose our rider or enter the outside delivery, not both.';
  end if;
  if rider is distinct from m.delivered_by and rider is not null
    and not exists (select from public.employees where id = rider and archived_at is null and status <> 'separated') then
    raise exception using errcode = '23514', message = 'Choose who delivered the stock.';
  end if;
  if char_length(outside) > 120 then
    raise exception using errcode = '23514', message = 'Keep the delivery name under 120 characters.';
  end if;
  -- INV-7: a return's reason is optional; a write-off keeps one. Other kinds have none.
  why := case when m.kind in ('Return to supplier', 'Return from job', 'Write-off') then nullif(btrim(p_reason), '') end;
  if m.kind = 'Write-off' and (why is null or char_length(why) > 200) then
    raise exception using errcode = '23514', message = 'Enter the reason, up to 200 characters.';
  end if;
  if char_length(why) > 200 then
    raise exception using errcode = '23514', message = 'Keep the reason under 200 characters.';
  end if;
  if p_photo is not null and p_photo is distinct from m.photo_path then perform public.inventory_check_file(p_photo); end if;
  if exists (select from jsonb_to_recordset(coalesce(p_lines, '[]')) as x(remove boolean) where x.remove)
    and not exists (select from public.inventory_movement_lines where movement_id = p_id
      and id not in (select x.id from jsonb_to_recordset(p_lines) as x(id uuid, remove boolean) where x.remove)) then
    raise exception using errcode = '23514', message = 'Keep at least one line. To undo the whole movement, cancel it.';
  end if;

  -- Only what changed is written, so an unchanged locked movement isn't refused.
  update public.inventory_movements set moved_on = p_date, employee_id = employee, job_order_number = job,
    supplier_id = new_supplier, proof_kind = new_proof_kind, proof_number = proof, photo_path = coalesce(p_photo, photo_path),
    delivered_by = rider, delivered_by_name = outside, reason = why
    where id = p_id and (moved_on, employee_id, job_order_number, supplier_id, proof_kind, proof_number, photo_path, delivered_by, delivered_by_name, reason)
      is distinct from (p_date, employee, job, new_supplier, new_proof_kind, proof, coalesce(p_photo, m.photo_path), rider, outside, why);

  for l in select * from jsonb_to_recordset(coalesce(p_lines, '[]')) as x(id uuid, quantity numeric, total numeric, item uuid, remove boolean) loop
    select item_id into was from public.inventory_movement_lines where id = l.id and movement_id = p_id;
    -- A line sent without an item keeps its item.
    target := coalesce(l.item, was);
    if (l.remove or target is distinct from was) and m.kind not in ('Receipt', 'Release') then
      raise exception using errcode = '23514', message = 'Only a receipt''s or release''s line changes its item or is removed.';
    end if;
    if l.remove then
      delete from public.inventory_movement_lines where id = l.id and movement_id = p_id;
      continue;
    end if;
    if l.quantity is null or l.quantity <> round(l.quantity, 2) or l.quantity <= 0 then
      raise exception using errcode = '23514', message = 'Enter every quantity above 0, with up to 2 decimals.';
    end if;
    if receipt and (l.total is null or l.total < 0) then
      raise exception using errcode = '23514', message = 'Enter a line total of 0 or more for every line.';
    end if;
    -- An unchanged item is kept even after it was archived.
    if target is distinct from was and not exists (select from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
      where i.id = target and i.archived_at is null and (receipt or c.stockroom = m.stockroom)) then
      raise exception using errcode = '23514', message = case when receipt then 'Choose an active item on every line.'
        else format('Choose an active item from the %s stockroom on every line.', m.stockroom) end;
    end if;
    update public.inventory_movement_lines set quantity = l.quantity, line_total = case when receipt then l.total end, item_id = target
      where id = l.id and movement_id = p_id
        and (quantity, line_total, item_id) is distinct from (l.quantity, case when receipt then l.total end, target);
  end loop;
end;
$$;

-- INV-8, INV-9: the new value of a line's item is the line's item now. A removed line has no new value, and
-- the earlier changes of a removed line are left out: its removal shows what it held.
create or replace function public.inventory_stock_card_changes(p_item uuid default null)
returns table (movement_id uuid, line_id uuid, kind public.inventory_movement_kind, item text, old jsonb, new jsonb, changed_by text, changed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.movement_id, c.line_id, m.kind, nullif(concat_ws(' ', i.name, i.size), ''), public.inventory_change_names(c.old),
    public.inventory_change_names((select jsonb_object_agg(k.key, case when k.key <> 'removed' then coalesce(
      (select n.old -> k.key from public.inventory_changes n
        where n.movement_id = c.movement_id and n.line_id is not distinct from c.line_id and n.id > c.id and n.old ? k.key
        order by n.id limit 1),
      (case when c.line_id is null then to_jsonb(m) else to_jsonb(l) || jsonb_build_object('item', concat_ws(' ', i.name, i.size)) end) -> k.key) end)
      from jsonb_object_keys(c.old) k(key))),
    a.display_name, c.changed_at
  from public.inventory_changes c
  join public.inventory_movements m on m.id = c.movement_id
  left join public.inventory_movement_lines l on l.id = c.line_id
  left join public.inventory_items i on i.id = l.item_id
  left join public.admin_accounts a on a.user_id = c.changed_by
  where public.has_permission('inventory', 'view') and not c.old ? 'cancelled_at'
    and (c.line_id is null or l.item_id = coalesce(p_item, l.item_id))
    and (p_item is null or c.movement_id in (select x.movement_id from public.inventory_movement_lines x where x.item_id = p_item));
$$;
