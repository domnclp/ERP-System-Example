-- INV-9: Inventory Edit changes a release, return or write-off too: a return's or write-off's reason
-- joins the fields. A write-off keeps a reason and its photo. The triggers keep the rest of the rules:
-- the count lock on the date and quantities, available stock on every date, and returns within what went out.
drop function public.inventory_change_movement(uuid, date, uuid, text, text, text, jsonb, uuid, public.inventory_proof_kind, uuid, text);
create function public.inventory_change_movement(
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
begin
  perform public.inventory_require('edit');
  -- Locks the movement's items in one order, like the other write functions, before reading the movement,
  -- so a cancel at the same time is seen.
  perform 1 from public.inventory_items
    where id in (select item_id from public.inventory_movement_lines where movement_id = p_id) order by id for update;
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

  -- Only what changed is written, so an unchanged locked movement isn't refused.
  update public.inventory_movements set moved_on = p_date, employee_id = employee, job_order_number = job,
    supplier_id = new_supplier, proof_kind = new_proof_kind, proof_number = proof, photo_path = coalesce(p_photo, photo_path),
    delivered_by = rider, delivered_by_name = outside, reason = why
    where id = p_id and (moved_on, employee_id, job_order_number, supplier_id, proof_kind, proof_number, photo_path, delivered_by, delivered_by_name, reason)
      is distinct from (p_date, employee, job, new_supplier, new_proof_kind, proof, coalesce(p_photo, m.photo_path), rider, outside, why);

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
revoke execute on function public.inventory_change_movement from public, anon;
grant execute on function public.inventory_change_movement to authenticated;
