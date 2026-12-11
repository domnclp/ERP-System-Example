-- INV-7: returns to supplier, returns from job and write-offs.
-- A return is linked to the receipt or issue its stock came on. A return to
-- supplier mirrors its receipt, so it can hold items from both stockrooms too.
alter table public.inventory_movements
  add column linked_id uuid references public.inventory_movements(id),
  add constraint inventory_return_linked check ((kind in ('Return to supplier', 'Return from job')) = (linked_id is not null)),
  add constraint inventory_write_off_proof check (kind <> 'Write-off' or (reason is not null and photo_path is not null)),
  drop constraint inventory_movement_stockroom,
  add constraint inventory_movement_stockroom check (kind in ('Receipt', 'Return to supplier') or stockroom is not null);
create index inventory_movements_linked on public.inventory_movements (linked_id);

-- Guard trigger: an item's returns never pass what its receipt brought in or
-- its issue took out. It runs for a return's lines and for a receipt's or
-- issue's lines, so a changed quantity can't drop below what went back.
create function public.inventory_return_within_source()
returns trigger language plpgsql set search_path = '' as $$
declare
  m record;
  source record;
  back_kind public.inventory_movement_kind;
  item record;
  sent numeric;
  back numeric;
begin
  select kind, linked_id into m from public.inventory_movements where id = new.movement_id;
  select id, kind into source from public.inventory_movements
    where id = case when m.kind in ('Return to supplier', 'Return from job') then m.linked_id
      when m.kind in ('Receipt', 'Issue') then new.movement_id end;
  if not found then return null; end if;
  back_kind := case source.kind when 'Receipt' then 'Return to supplier' when 'Issue' then 'Return from job' end;
  if m.kind in ('Return to supplier', 'Return from job') and m.kind is distinct from back_kind then
    raise exception using errcode = '23514', message = 'A return to supplier needs its receipt, and a return from job its issue.';
  end if;

  select coalesce(sum(quantity), 0) into sent from public.inventory_movement_lines
    where movement_id = source.id and item_id = new.item_id;
  select coalesce(sum(l.quantity), 0) into back from public.inventory_movement_lines l
    join public.inventory_movements r on r.id = l.movement_id
    where r.linked_id = source.id and r.kind = back_kind and l.item_id = new.item_id;
  if back <= sent then return null; end if;

  select i.name, i.unit into item from public.inventory_items i where i.id = new.item_id;
  if m.kind = back_kind and sent = 0 then
    raise exception using errcode = '23514', message = format('%s isn''t on this %s.', item.name, lower(source.kind::text));
  elsif m.kind = back_kind then
    raise exception using errcode = '23514', message = format('Only %s %s of %s can come back on this %s. Lower the quantity.',
      trim_scale(sent - back + new.quantity), item.unit, item.name, lower(source.kind::text));
  else
    raise exception using errcode = '23514', message = format('%s %s of %s on this %s already came back. Enter at least that.',
      trim_scale(back), item.unit, item.name, lower(source.kind::text));
  end if;
end;
$$;
create trigger inventory_return_within_source after insert or update of item_id, quantity on public.inventory_movement_lines
  for each row execute function public.inventory_return_within_source();

-- INV-7: a return and its lines, all or nothing. The linked receipt makes it a
-- return to supplier, the linked issue a return from job. p_lines: [{ item, quantity }].
-- Returns the kind it recorded.
create function public.inventory_record_return(p_id uuid, p_linked uuid, p_date date, p_reason text, p_photo text, p_lines jsonb)
returns public.inventory_movement_kind language plpgsql security definer set search_path = '' as $$
declare
  source record;
  done public.inventory_movement_kind;
  return_kind public.inventory_movement_kind;
  reason text := nullif(btrim(p_reason), '');
  l record;
begin
  perform public.inventory_require('create');
  select kind into done from public.inventory_movements where id = p_id;
  if found then return done; end if;
  select id, kind, stockroom, moved_on into source from public.inventory_movements where id = p_linked and kind in ('Receipt', 'Issue');
  if not found then
    raise exception using errcode = '23514', message = 'Choose the receipt or issue the stock came on.';
  end if;
  return_kind := case source.kind when 'Receipt' then 'Return to supplier' else 'Return from job' end;
  if p_date is null or p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Enter a return date on or before today.';
  end if;
  if p_date < source.moved_on then
    raise exception using errcode = '23514', message = format('Enter a return date on or after the %s date, %s.',
      lower(source.kind::text), to_char(source.moved_on, 'Mon FMDD, YYYY'));
  end if;
  if char_length(reason) > 200 then
    raise exception using errcode = '23514', message = 'Keep the reason under 200 characters.';
  end if;
  if p_photo is not null then perform public.inventory_check_file(p_photo); end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception using errcode = '23514', message = 'Enter a quantity for at least one item.';
  end if;

  -- Locks every item in one order, like the other write functions.
  perform 1 from public.inventory_items
    where id in (select x.item from jsonb_to_recordset(p_lines) as x(item uuid)) order by id for update;

  insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, reason, photo_path, linked_id)
    values (p_id, return_kind, source.stockroom, p_date, auth.uid(), reason, p_photo, source.id);

  for l in select * from jsonb_to_recordset(p_lines) as x(item uuid, quantity numeric) loop
    if l.quantity is null or l.quantity <= 0 or l.quantity <> round(l.quantity, 2) then
      raise exception using errcode = '23514', message = 'Enter every quantity above 0, with up to 2 decimals.';
    end if;
    insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
      values (gen_random_uuid(), p_id, l.item, l.quantity);
  end loop;
  return return_kind;
end;
$$;

-- INV-7: a write-off removes damaged stock with a reason and a required photo.
create function public.inventory_record_write_off(p_id uuid, p_item uuid, p_date date, p_quantity numeric, p_reason text, p_photo text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  room public.inventory_stockroom;
begin
  perform public.inventory_require('create');
  if exists (select from public.inventory_movements where id = p_id) then return; end if;
  if p_date is null or p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Enter a write-off date on or before today.';
  end if;
  if p_quantity is null or p_quantity <= 0 or p_quantity <> round(p_quantity, 2) then
    raise exception using errcode = '23514', message = 'Enter a quantity above 0, with up to 2 decimals.';
  end if;
  if nullif(btrim(p_reason), '') is null or char_length(btrim(p_reason)) > 200 then
    raise exception using errcode = '23514', message = 'Enter the reason, up to 200 characters.';
  end if;
  if p_photo is null then
    raise exception using errcode = '23514', message = 'Attach a photo of the damaged stock.';
  end if;
  perform public.inventory_check_file(p_photo);
  select c.stockroom into room from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
    where i.id = p_item and i.archived_at is null for update of i;
  if room is null then
    raise exception using errcode = '23514', message = 'This item is archived or unavailable. Refresh the page.';
  end if;
  insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, reason, photo_path)
    values (p_id, 'Write-off', room, p_date, auth.uid(), btrim(p_reason), p_photo);
  insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
    values (gen_random_uuid(), p_id, p_item, p_quantity);
end;
$$;

-- INV-8: a return shows the supplier, proof and receiver of its receipt, or the employee
-- and job order number of its issue.
create or replace function public.inventory_stock_card(p_item uuid)
returns table (
  line_id uuid, movement_id uuid, kind public.inventory_movement_kind, moved_on date, recorded_at timestamptz,
  quantity numeric, line_total numeric, supplier text, proof_kind public.inventory_proof_kind,
  proof_number text, photo_path text, recorded_by text, employee text, job_order_number text, reason text
)
language sql stable security definer set search_path = '' as $$
  select l.id, m.id, m.kind, m.moved_on, m.recorded_at,
    case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end,
    l.line_total, s.name, coalesce(m.proof_kind, src.proof_kind), coalesce(m.proof_number, src.proof_number), m.photo_path,
    a.display_name, e.first_name || ' ' || e.last_name, coalesce(m.job_order_number, src.job_order_number), m.reason
  from public.inventory_movement_lines l
  join public.inventory_movements m on m.id = l.movement_id
  left join public.inventory_movements src on src.id = m.linked_id
  left join public.inventory_suppliers s on s.id = coalesce(m.supplier_id, src.supplier_id)
  left join public.admin_accounts a on a.user_id = m.recorded_by
  left join public.employees e on e.id = coalesce(m.employee_id, src.employee_id)
  where l.item_id = p_item and public.has_permission('inventory', 'view');
$$;

revoke execute on function public.inventory_return_within_source from public, anon, authenticated;
revoke execute on function public.inventory_record_return, public.inventory_record_write_off, public.inventory_stock_card from public, anon;
grant execute on function public.inventory_record_return, public.inventory_record_write_off, public.inventory_stock_card to authenticated;

-- INV-7: a changed date keeps every return on or after its receipt or issue.
create function public.inventory_return_after_source()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select from public.inventory_movements s where s.id = new.linked_id and s.moved_on > new.moved_on)
    or exists (select from public.inventory_movements r where r.linked_id = new.id and r.moved_on < new.moved_on) then
    raise exception using errcode = '23514', message = 'A return can''t be dated before its receipt or issue. Choose another date.';
  end if;
  return null;
end;
$$;
create trigger inventory_return_after_source after update of moved_on on public.inventory_movements
  for each row execute function public.inventory_return_after_source();
revoke execute on function public.inventory_return_after_source from public, anon, authenticated;
