-- INV-5, INV-8: suppliers, receipts, the stock card and the inventory bucket.
create type public.inventory_proof_kind as enum ('Sales invoice', 'Official receipt', 'Other receipt');

create table public.inventory_suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  archived_at timestamptz
);
create unique index inventory_suppliers_name on public.inventory_suppliers (lower(btrim(name)));

-- Movements have no rows yet, so the receipt check applies from the start.
alter table public.inventory_movements
  add column employee_id uuid references public.employees(id),
  add column supplier_id uuid references public.inventory_suppliers(id),
  add column proof_kind public.inventory_proof_kind,
  add column proof_number text check (char_length(btrim(proof_number)) between 1 and 60),
  add column photo_path text unique,
  add constraint inventory_receipt_proof check (kind <> 'Receipt' or (
    employee_id is not null and supplier_id is not null and proof_kind is not null
    and proof_number is not null and photo_path is not null));
create index inventory_movements_supplier on public.inventory_movements (supplier_id);
alter table public.inventory_movement_lines
  add constraint inventory_lines_quantity_centi check (quantity = round(quantity, 2));

alter table public.inventory_suppliers enable row level security;
revoke all on public.inventory_suppliers from public, anon, authenticated;
grant select on public.inventory_suppliers to authenticated;
-- Inventory Edit archives and restores a supplier. New ones come with a receipt.
grant update (archived_at) on public.inventory_suppliers to authenticated;
create policy inventory_suppliers_view on public.inventory_suppliers for select to authenticated
  using ((select public.has_permission('inventory', 'view')));
create policy inventory_suppliers_edit on public.inventory_suppliers for update to authenticated
  using ((select public.has_permission('inventory', 'edit')))
  with check ((select public.has_permission('inventory', 'edit')));

-- The same file rules as Maintenance: JPG, PNG, WebP or PDF, up to 6 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inventory', 'inventory', false, 6291456, array['image/jpeg','image/png','image/webp','application/pdf']);

create policy inventory_files_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'inventory'
  and (select public.has_permission('inventory', 'view')) and (select public.has_permission('inventory', 'create'))
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and name ~ '^movements/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
);
create policy inventory_files_view on storage.objects for select to authenticated using (
  bucket_id = 'inventory' and (select public.has_permission('inventory', 'view'))
  and exists (select from public.inventory_movements m where m.photo_path = storage.objects.name)
);

create function public.inventory_require(p_action public.app_action)
returns void language plpgsql set search_path = '' as $$
begin
  if not public.has_permission('inventory', 'view') or not public.has_permission('inventory', p_action) then
    raise exception using errcode = '42501', message = 'You do not have permission to make this Inventory change.';
  end if;
end;
$$;

create function public.inventory_check_file(p_path text)
returns void language plpgsql set search_path = '' as $$
begin
  if not exists (
    select from storage.objects o where o.bucket_id = 'inventory' and o.name = p_path
      and (storage.foldername(o.name))[1] = 'movements'
      and (storage.foldername(o.name))[2] = (select auth.uid())::text
      and o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp','application/pdf')
  ) then
    raise exception using errcode = '23514', message = 'The photo could not be verified. Choose the file again.';
  end if;
end;
$$;

-- INV-5: one receipt and its lines, all or nothing. A typed supplier name that
-- isn't saved is added; a line without an item adds the item (INV-4's rules).
-- p_lines: [{ item, name, category, unit, quantity, total }].
create function public.inventory_record_receipt(
  p_id uuid, p_stockroom public.inventory_stockroom, p_date date, p_supplier text,
  p_proof_kind public.inventory_proof_kind, p_proof_number text, p_photo text, p_employee uuid, p_lines jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  supplier uuid;
  l record;
  item uuid;
  room public.inventory_stockroom;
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
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception using errcode = '23514', message = 'Add at least one line.';
  end if;

  insert into public.inventory_suppliers (name) values (btrim(p_supplier)) on conflict do nothing;
  select s.id into supplier from public.inventory_suppliers s
    where lower(btrim(s.name)) = lower(btrim(p_supplier)) and s.archived_at is null;
  if supplier is null then
    raise exception using errcode = '23514', message = 'This supplier is archived. Restore it on Suppliers, then try again.';
  end if;

  insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, employee_id, supplier_id, proof_kind, proof_number, photo_path)
    values (p_id, 'Receipt', p_stockroom, p_date, auth.uid(), p_employee, supplier, p_proof_kind, btrim(p_proof_number), p_photo);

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
    select c.stockroom into room from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
      where i.id = item and i.archived_at is null for update of i;
    if room is null then
      raise exception using errcode = '23514', message = 'An item on this receipt is archived or unavailable. Refresh the page.';
    end if;
    if room <> p_stockroom then
      raise exception using errcode = '23514', message = 'Every item on a receipt must be in its stockroom.';
    end if;
    insert into public.inventory_movement_lines (id, movement_id, item_id, quantity, line_total)
      values (gen_random_uuid(), p_id, item, l.quantity, l.total);
  end loop;
end;
$$;

-- Names for the receipt form's receiver list, without Employees View.
create function public.inventory_employees()
returns table (id uuid, name text) language sql stable security definer set search_path = '' as $$
  select e.id, e.last_name || ', ' || e.first_name from public.employees e
  where e.archived_at is null and e.status <> 'separated' and public.has_permission('inventory', 'create')
  order by e.last_name, e.first_name;
$$;

-- INV-8: an item's movements with signed quantities and the names a stock card shows.
create function public.inventory_stock_card(p_item uuid)
returns table (
  movement_id uuid, kind public.inventory_movement_kind, moved_on date, recorded_at timestamptz,
  quantity numeric, line_total numeric, supplier text, proof_kind public.inventory_proof_kind,
  proof_number text, photo_path text, recorded_by text, employee text
)
language sql stable security definer set search_path = '' as $$
  select m.id, m.kind, m.moved_on, m.recorded_at,
    case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end,
    l.line_total, s.name, m.proof_kind, m.proof_number, m.photo_path, a.display_name,
    e.first_name || ' ' || e.last_name
  from public.inventory_movement_lines l
  join public.inventory_movements m on m.id = l.movement_id
  left join public.inventory_suppliers s on s.id = m.supplier_id
  left join public.admin_accounts a on a.user_id = m.recorded_by
  left join public.employees e on e.id = m.employee_id
  where l.item_id = p_item and public.has_permission('inventory', 'view');
$$;

revoke execute on function public.inventory_require, public.inventory_check_file from public, anon, authenticated;
revoke execute on function public.inventory_record_receipt, public.inventory_employees, public.inventory_stock_card from public, anon;
grant execute on function public.inventory_record_receipt, public.inventory_employees, public.inventory_stock_card to authenticated;
