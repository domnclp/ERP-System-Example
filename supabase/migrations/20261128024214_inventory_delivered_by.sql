-- INV-5: a receipt records who delivered it: one of our drivers (an employee) or an outside delivery by name.
alter table public.inventory_movements
  add column delivered_by uuid references public.employees (id),
  add column delivered_by_name text check (length(delivered_by_name) <= 120),
  add constraint inventory_movements_delivered_by_one check (delivered_by is null or delivered_by_name is null);

drop function public.inventory_record_receipt(uuid, date, text, public.inventory_proof_kind, text, text, uuid, jsonb);
create function public.inventory_record_receipt(
  p_id uuid, p_date date, p_supplier text,
  p_proof_kind public.inventory_proof_kind, p_proof_number text, p_photo text, p_employee uuid, p_lines jsonb,
  p_delivered_by uuid default null, p_delivered_by_name text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  supplier uuid;
  l record;
  item uuid;
begin
  perform public.inventory_require('create');
  if exists (select from public.inventory_movements where id = p_id) then return; end if;
  if p_date is null or p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Enter a receipt date on or before today.';
  end if;
  if nullif(btrim(p_supplier), '') is null then
    raise exception using errcode = '23514', message = 'Enter the supplier.';
  end if;
  if p_proof_kind is null or nullif(btrim(p_proof_number), '') is null then
    raise exception using errcode = '23514', message = 'Choose the proof of purchase and enter its number.';
  end if;
  if p_photo is null then
    raise exception using errcode = '23514', message = 'Attach a photo of the proof of purchase.';
  end if;
  perform public.inventory_check_file(p_photo);
  if not exists (select from public.employees where id = p_employee and archived_at is null and status <> 'separated') then
    raise exception using errcode = '23514', message = 'Choose who received the stock.';
  end if;
  if p_delivered_by is not null and nullif(btrim(p_delivered_by_name), '') is not null then
    raise exception using errcode = '23514', message = 'Choose our driver or enter the outside delivery, not both.';
  end if;
  if p_delivered_by is not null and not exists (select from public.employees where id = p_delivered_by and archived_at is null and status <> 'separated') then
    raise exception using errcode = '23514', message = 'Choose who delivered the stock.';
  end if;
  if length(btrim(p_delivered_by_name)) > 120 then
    raise exception using errcode = '23514', message = 'Keep the delivery name under 120 characters.';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception using errcode = '23514', message = 'Add at least one line.';
  end if;

  insert into public.inventory_suppliers (name) values (btrim(p_supplier)) on conflict do nothing;
  select s.id into supplier from public.inventory_suppliers s
    where lower(btrim(s.name)) = lower(btrim(p_supplier)) and s.archived_at is null;
  if supplier is null then
    raise exception using errcode = '23514', message = 'This supplier is archived. Restore it on Suppliers, then try again.';
  end if;

  insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, employee_id, supplier_id, proof_kind, proof_number, photo_path,
      delivered_by, delivered_by_name)
    values (p_id, 'Receipt', null, p_date, auth.uid(), p_employee, supplier, p_proof_kind, btrim(p_proof_number), p_photo,
      p_delivered_by, nullif(btrim(p_delivered_by_name), ''));

  for l in select * from jsonb_to_recordset(p_lines) as x(item uuid, name text, category uuid, unit text, quantity numeric, total numeric) loop
    if l.quantity is null or l.quantity <= 0 or l.total is null or l.total < 0 then
      raise exception using errcode = '23514', message = 'Enter a quantity above 0 and a line total for every line.';
    end if;
    if l.item is null then
      insert into public.inventory_items (category_id, name, unit) values (l.category, btrim(l.name), btrim(l.unit))
        returning id into item;
    else
      item := l.item;
    end if;
    -- Locks the item so later writes that take stock wait for this one.
    perform 1 from public.inventory_items where id = item and archived_at is null for update;
    if not found then
      raise exception using errcode = '23514', message = 'An item on this receipt is archived or unavailable. Refresh the page.';
    end if;
    insert into public.inventory_movement_lines (id, movement_id, item_id, quantity, line_total)
      values (gen_random_uuid(), p_id, item, l.quantity, l.total);
  end loop;
end;
$$;
revoke execute on function public.inventory_record_receipt from public, anon;
grant execute on function public.inventory_record_receipt to authenticated;
