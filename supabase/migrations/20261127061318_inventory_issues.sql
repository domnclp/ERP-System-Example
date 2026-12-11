-- INV-6: issues. A Materials issue needs a job order number; an Office issue
-- is office use and keeps none. No balance goes below 0.
alter table public.inventory_movements
  add column job_order_number text check (char_length(btrim(job_order_number)) between 1 and 60),
  add constraint inventory_issue_job_order check (kind <> 'Issue' or (
    employee_id is not null and (stockroom = 'Materials') = (job_order_number is not null)));

-- Guard trigger: a line that leaves its item below 0 is refused, whoever writes it.
create function public.inventory_balance_not_below_zero()
returns trigger language plpgsql set search_path = '' as $$
declare
  item record;
  balance numeric;
  taken numeric;
begin
  -- Locks the item, so two writes can't both take its last stock.
  select i.name, i.unit into item from public.inventory_items i where i.id = new.item_id for update;
  select b.balance into balance from public.inventory_balances b where b.item_id = new.item_id;
  if balance < 0 then
    select case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then new.quantity else -new.quantity end
      into taken from public.inventory_movements m where m.id = new.movement_id;
    raise exception using errcode = '23514', message = format('%s has a balance of %s %s. Lower the quantity.',
      item.name, trim_scale(balance + taken), item.unit);
  end if;
  return null;
end;
$$;
create trigger inventory_balance_not_below_zero after insert or update of item_id, quantity on public.inventory_movement_lines
  for each row execute function public.inventory_balance_not_below_zero();

-- INV-6: one issue and its lines, all or nothing. p_lines: [{ item, quantity }].
create function public.inventory_record_issue(
  p_id uuid, p_stockroom public.inventory_stockroom, p_date date, p_employee uuid, p_job_order text, p_photo text, p_lines jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  job text := case when p_stockroom = 'Materials' then nullif(btrim(p_job_order), '') end;
  l record;
  room public.inventory_stockroom;
begin
  perform public.inventory_require('create');
  if exists (select from public.inventory_movements where id = p_id) then return; end if;
  if p_stockroom is null then
    raise exception using errcode = '23514', message = 'Choose the stockroom.';
  end if;
  if p_date is null or p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Enter an issue date on or before today.';
  end if;
  if not exists (select from public.employees where id = p_employee and archived_at is null and status <> 'separated') then
    raise exception using errcode = '23514', message = 'Choose who took the stock.';
  end if;
  if p_stockroom = 'Materials' and job is null then
    raise exception using errcode = '23514', message = 'Enter the job order number.';
  end if;
  if p_photo is not null then perform public.inventory_check_file(p_photo); end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception using errcode = '23514', message = 'Add at least one line.';
  end if;

  -- Locks every item in one order, so two issues can't deadlock or take the same stock.
  perform 1 from public.inventory_items
    where id in (select x.item from jsonb_to_recordset(p_lines) as x(item uuid)) order by id for update;

  insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, employee_id, job_order_number, photo_path)
    values (p_id, 'Issue', p_stockroom, p_date, auth.uid(), p_employee, job, p_photo);

  for l in select * from jsonb_to_recordset(p_lines) as x(item uuid, quantity numeric) loop
    if l.quantity is null or l.quantity <= 0 then
      raise exception using errcode = '23514', message = 'Enter a quantity above 0 for every line.';
    end if;
    select c.stockroom into room from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
      where i.id = l.item and i.archived_at is null;
    if room is null then
      raise exception using errcode = '23514', message = 'An item on this issue is archived or unavailable. Refresh the page.';
    end if;
    if room <> p_stockroom then
      raise exception using errcode = '23514', message = 'Every item on an issue must be in its stockroom.';
    end if;
    insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
      values (gen_random_uuid(), p_id, l.item, l.quantity);
  end loop;
end;
$$;

-- INV-8: the stock card adds each movement's job order number.
drop function public.inventory_stock_card(uuid);
create function public.inventory_stock_card(p_item uuid)
returns table (
  line_id uuid, movement_id uuid, kind public.inventory_movement_kind, moved_on date, recorded_at timestamptz,
  quantity numeric, line_total numeric, supplier text, proof_kind public.inventory_proof_kind,
  proof_number text, photo_path text, recorded_by text, employee text, job_order_number text
)
language sql stable security definer set search_path = '' as $$
  select l.id, m.id, m.kind, m.moved_on, m.recorded_at,
    case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end,
    l.line_total, s.name, m.proof_kind, m.proof_number, m.photo_path, a.display_name,
    e.first_name || ' ' || e.last_name, m.job_order_number
  from public.inventory_movement_lines l
  join public.inventory_movements m on m.id = l.movement_id
  left join public.inventory_suppliers s on s.id = m.supplier_id
  left join public.admin_accounts a on a.user_id = m.recorded_by
  left join public.employees e on e.id = m.employee_id
  where l.item_id = p_item and public.has_permission('inventory', 'view');
$$;

revoke execute on function public.inventory_balance_not_below_zero from public, anon, authenticated;
revoke execute on function public.inventory_record_issue, public.inventory_stock_card from public, anon;
grant execute on function public.inventory_record_issue, public.inventory_stock_card to authenticated;
