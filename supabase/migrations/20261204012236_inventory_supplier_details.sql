-- INV-5: a supplier has a name and address, as printed on its proof of purchase, and may have a
-- phone number and a contact person. Suppliers saved before this have no address yet, so it stays
-- nullable; the receipt asks for it.
alter table public.inventory_suppliers
  add column address text check (char_length(btrim(address)) between 1 and 200),
  add column phone text check (char_length(btrim(phone)) between 1 and 40),
  add column contact_person text check (char_length(btrim(contact_person)) between 1 and 120);

-- INV-5: a filled address can be changed, never cleared.
create function public.inventory_supplier_keeps_address()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.address is not null and new.address is null then
    raise exception using errcode = '23514', message = 'A supplier''s address can''t be cleared. Enter the new address instead.';
  end if;
  return new;
end;
$$;
create trigger inventory_suppliers_keep_address before update of address on public.inventory_suppliers
  for each row execute function public.inventory_supplier_keeps_address();
revoke execute on function public.inventory_supplier_keeps_address from public, anon, authenticated;

-- INV-5: the receipt takes the supplier's details. A new supplier, or a saved one with no address,
-- needs an address. A given phone or contact person fills only an empty field: Inventory Create
-- never changes a supplier's filled details.
drop function public.inventory_record_receipt(uuid, date, text, public.inventory_proof_kind, text, text, uuid, jsonb, uuid, text);
create function public.inventory_record_receipt(
  p_id uuid, p_date date, p_supplier text,
  p_proof_kind public.inventory_proof_kind, p_proof_number text, p_photo text, p_employee uuid, p_lines jsonb,
  p_delivered_by uuid default null, p_delivered_by_name text default null,
  p_supplier_address text default null, p_supplier_phone text default null, p_supplier_contact text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  supplier uuid;
  saved record;
  new_address text := nullif(btrim(p_supplier_address), '');
  new_phone text := nullif(btrim(p_supplier_phone), '');
  new_contact text := nullif(btrim(p_supplier_contact), '');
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

  if char_length(new_address) > 200 then
    raise exception using errcode = '23514', message = 'Keep the address under 200 characters.';
  end if;
  if char_length(new_phone) > 40 then
    raise exception using errcode = '23514', message = 'Keep the phone number under 40 characters.';
  end if;
  if char_length(new_contact) > 120 then
    raise exception using errcode = '23514', message = 'Keep the contact person under 120 characters.';
  end if;
  select s.archived_at, s.address into saved from public.inventory_suppliers s where lower(btrim(s.name)) = lower(btrim(p_supplier));
  if saved.archived_at is not null then
    raise exception using errcode = '23514', message = 'This supplier is archived. Restore it on Suppliers, then try again.';
  end if;
  if saved.address is null and new_address is null then
    raise exception using errcode = '23514', message = 'Enter the supplier''s address.';
  end if;

  insert into public.inventory_suppliers (name) values (btrim(p_supplier)) on conflict do nothing;
  update public.inventory_suppliers s
    set address = coalesce(s.address, new_address), phone = coalesce(s.phone, new_phone),
      contact_person = coalesce(s.contact_person, new_contact)
    where lower(btrim(s.name)) = lower(btrim(p_supplier)) and s.archived_at is null
    returning s.id into supplier;
  if supplier is null then
    raise exception using errcode = '23514', message = 'This supplier is archived. Restore it on Suppliers, then try again.';
  end if;

  insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, employee_id, supplier_id, proof_kind, proof_number, photo_path,
      delivered_by, delivered_by_name)
    values (p_id, 'Receipt', null, p_date, auth.uid(), p_employee, supplier, p_proof_kind, btrim(p_proof_number), p_photo,
      p_delivered_by, nullif(btrim(p_delivered_by_name), ''));

  for l in select * from jsonb_to_recordset(p_lines) as x(item uuid, name text, size text, category uuid, unit text, quantity numeric, total numeric) loop
    if l.quantity is null or l.quantity <= 0 or l.total is null or l.total < 0 then
      raise exception using errcode = '23514', message = 'Enter a quantity above 0 and a line total for every line.';
    end if;
    if l.item is null then
      insert into public.inventory_items (category_id, name, size, unit) values (l.category, btrim(l.name), nullif(btrim(l.size), ''), btrim(l.unit))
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
