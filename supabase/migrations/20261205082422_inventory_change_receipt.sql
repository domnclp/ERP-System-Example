-- INV-9: Inventory Edit changes a receipt's supplier, proof kind and delivered by too. The count lock
-- narrows to the date and quantities. The manual adjustment is gone: only counts make adjustments.

-- The lock covers only the date and a line's quantity or item. The price, supplier, proof, people and
-- photo stay changeable after a count.
create or replace function public.inventory_unchanged_after_count()
returns trigger language plpgsql set search_path = '' as $$
declare
  movement uuid := coalesce((to_jsonb(old) ->> 'movement_id')::uuid, old.id);
  line uuid := case when tg_table_name = 'inventory_movement_lines' then old.id end;
  counted record;
begin
  select concat_ws(' ', i.name, i.size) as name, k.counted_at into counted
  from public.inventory_movements m
  join public.inventory_movement_lines l on l.movement_id = m.id
  join public.inventory_counts k on k.item_id = l.item_id and k.state <> 'refused' and k.counted_at > m.recorded_at
  join public.inventory_items i on i.id = l.item_id
  where m.id = movement and (line is null or l.id = line)
  order by k.counted_at limit 1;
  if found then
    raise exception using errcode = '23514', message = format(
      'This movement is locked: %s was counted on %s. A count fixes a wrong quantity.',
      counted.name, to_char(counted.counted_at at time zone 'Asia/Manila', 'Mon FMDD, YYYY'));
  end if;
  return new;
end;
$$;
drop trigger inventory_movement_unchanged_after_count on public.inventory_movements;
create trigger inventory_movement_unchanged_after_count before update of moved_on on public.inventory_movements
  for each row when (old.moved_on is distinct from new.moved_on) execute function public.inventory_unchanged_after_count();
drop trigger inventory_line_unchanged_after_count on public.inventory_movement_lines;
create trigger inventory_line_unchanged_after_count before update of quantity, item_id on public.inventory_movement_lines
  for each row when ((old.quantity, old.item_id) is distinct from (new.quantity, new.item_id))
  execute function public.inventory_unchanged_after_count();

-- INV-9: Inventory Edit changes a movement with the same rules as recording it. p_photo null keeps the
-- photo. p_lines: [{ id, quantity, total }]. A receipt also takes its supplier, proof kind and who
-- delivered it: our rider (p_delivered_by) or an outside delivery (p_delivered_by_name), never both.
-- Only what changed is written. The triggers lock, log and check balances.
drop function public.inventory_change_movement(uuid, date, uuid, text, text, text, jsonb);
create function public.inventory_change_movement(
  p_id uuid, p_date date, p_employee uuid, p_job_order text, p_proof_number text, p_photo text, p_lines jsonb,
  p_supplier uuid default null, p_proof_kind public.inventory_proof_kind default null,
  p_delivered_by uuid default null, p_delivered_by_name text default null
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
begin
  perform public.inventory_require('edit');
  select * into m from public.inventory_movements where id = p_id;
  if not found then
    raise exception using errcode = '23514', message = 'This movement is unavailable. Refresh the page.';
  end if;
  if exists (select from public.inventory_counts where movement_id = p_id) then
    raise exception using errcode = '23514', message = 'A count made this adjustment, so it can''t be changed.';
  end if;
  -- Locks the movement's items in one order, like the other write functions.
  perform 1 from public.inventory_items
    where id in (select item_id from public.inventory_movement_lines where movement_id = p_id) order by id for update;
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
  if p_photo is not null and p_photo is distinct from m.photo_path then perform public.inventory_check_file(p_photo); end if;

  -- Only what changed is written, so an unchanged locked movement isn't refused.
  update public.inventory_movements set moved_on = p_date, employee_id = employee, job_order_number = job,
    supplier_id = new_supplier, proof_kind = new_proof_kind, proof_number = proof, photo_path = coalesce(p_photo, photo_path),
    delivered_by = rider, delivered_by_name = outside
    where id = p_id and (moved_on, employee_id, job_order_number, supplier_id, proof_kind, proof_number, photo_path, delivered_by, delivered_by_name)
      is distinct from (p_date, employee, job, new_supplier, new_proof_kind, proof, coalesce(p_photo, m.photo_path), rider, outside);

  for l in select * from jsonb_to_recordset(coalesce(p_lines, '[]')) as x(id uuid, quantity numeric, total numeric) loop
    if l.quantity is null or l.quantity <> round(l.quantity, 2) or l.quantity <= 0 then
      raise exception using errcode = '23514', message = 'Enter every quantity above 0, with up to 2 decimals.';
    end if;
    if receipt and (l.total is null or l.total < 0) then
      raise exception using errcode = '23514', message = 'Enter a line total of 0 or more for every line.';
    end if;
    update public.inventory_movement_lines set quantity = l.quantity, line_total = case when receipt then l.total end
      where id = l.id and movement_id = p_id
        and (quantity, line_total) is distinct from (l.quantity, case when receipt then l.total end);
  end loop;
end;
$$;

drop function public.inventory_record_adjustment(uuid, uuid, date, numeric, text);

-- INV-8, INV-9: a change log entry's values with names in place of the ids it keeps.
create function public.inventory_change_names(p jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select p
    || case when p ? 'employee_id' then jsonb_build_object('employee_id',
      (select e.first_name || ' ' || e.last_name from public.employees e where e.id = (p ->> 'employee_id')::uuid)) else '{}' end
    || case when p ? 'delivered_by' then jsonb_build_object('delivered_by',
      (select e.first_name || ' ' || e.last_name from public.employees e where e.id = (p ->> 'delivered_by')::uuid)) else '{}' end
    || case when p ? 'supplier_id' then jsonb_build_object('supplier_id',
      (select s.name from public.inventory_suppliers s where s.id = (p ->> 'supplier_id')::uuid)) else '{}' end;
$$;

-- INV-8, INV-9: each change with its old and new values and who made it. A value's new one is the next
-- change's old one, or what the movement or line holds now. A line's change names its item, so a receipt
-- with several lines reads right. Without p_item, every item's changes.
drop function public.inventory_stock_card_changes(uuid);
create function public.inventory_stock_card_changes(p_item uuid default null)
returns table (movement_id uuid, line_id uuid, kind public.inventory_movement_kind, item text, old jsonb, new jsonb, changed_by text, changed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.movement_id, c.line_id, m.kind, nullif(concat_ws(' ', i.name, i.size), ''), public.inventory_change_names(c.old),
    public.inventory_change_names((select jsonb_object_agg(k.key, coalesce(
      (select n.old -> k.key from public.inventory_changes n
        where n.movement_id = c.movement_id and n.line_id is not distinct from c.line_id and n.id > c.id and n.old ? k.key
        order by n.id limit 1),
      (case when c.line_id is null then to_jsonb(m) else to_jsonb(l) end) -> k.key))
      from jsonb_object_keys(c.old) k(key))),
    a.display_name, c.changed_at
  from public.inventory_changes c
  join public.inventory_movements m on m.id = c.movement_id
  left join public.inventory_movement_lines l on l.id = c.line_id
  left join public.inventory_items i on i.id = l.item_id
  left join public.admin_accounts a on a.user_id = c.changed_by
  where public.has_permission('inventory', 'view')
    and (p_item is null or (c.movement_id in (select x.movement_id from public.inventory_movement_lines x where x.item_id = p_item)
      and (c.line_id is null or l.item_id = p_item)));
$$;

revoke execute on function public.inventory_change_names from public, anon, authenticated;
revoke execute on function public.inventory_change_movement, public.inventory_stock_card_changes from public, anon;
grant execute on function public.inventory_change_movement, public.inventory_stock_card_changes to authenticated;

-- INV-2, INV-9: a changed receipt or return from job brings stock in, so its refusal says how much
-- is needed instead of how much is available.
create or replace function public.inventory_balance_not_below_zero()
returns trigger language plpgsql set search_path = '' as $$
declare
  item record;
  moved record;
  final numeric;
  lowest numeric;
begin
  -- Locks the item, so two writes can't both take its last stock.
  select concat_ws(' ', i.name, i.size) as name, i.unit into item from public.inventory_items i where i.id = new.item_id for update;
  select m.moved_on, case when m.kind in ('Release', 'Return to supplier', 'Write-off') then new.quantity else -new.quantity end as taken
    into moved from public.inventory_movements m where m.id = new.movement_id;
  -- The running balance in stock card order (INV-8), from this movement's date on.
  -- Same-time rows put stock coming in first.
  select min(run) filter (where x.moved_on >= moved.moved_on), sum(signed) into lowest, final from (
    select m.moved_on, s.signed,
      sum(s.signed) over (order by m.moved_on, m.recorded_at, s.signed desc rows unbounded preceding) as run
    from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    cross join lateral (select case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end as signed) s
    where l.item_id = new.item_id
  ) x;
  if least(final, lowest) < 0 and moved.taken < 0 then
    raise exception using errcode = '23514', message = format('This leaves %s below 0. Enter at least %s %s.',
      item.name, trim_scale(new.quantity - least(final, lowest)), item.unit);
  end if;
  if final < 0 then
    raise exception using errcode = '23514', message = format('%s has an available stock of %s %s. Lower the quantity.',
      item.name, trim_scale(final + moved.taken), item.unit);
  end if;
  if lowest < 0 then
    raise exception using errcode = '23514', message = format('%s has only %s %s on %s. Lower the quantity or change the date.',
      item.name, trim_scale(greatest(lowest + moved.taken, 0)), item.unit, to_char(moved.moved_on, 'Mon FMDD, YYYY'));
  end if;
  return null;
end;
$$;
