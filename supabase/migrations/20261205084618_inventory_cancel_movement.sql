-- INV-7, INV-9: Inventory Edit cancels a movement that should never have been recorded, such as a receipt
-- saved twice. It stays on the stock card with its reason, who and when, and counts for nothing.

alter table public.inventory_movements
  add column cancelled_at timestamptz,
  add column cancelled_by uuid references auth.users (id),
  add column cancel_reason text check (char_length(btrim(cancel_reason)) between 1 and 200),
  add constraint inventory_movement_cancelled
    check ((cancelled_at is null) = (cancelled_by is null) and (cancelled_at is null) = (cancel_reason is null));
grant select (cancelled_at, cancelled_by, cancel_reason) on public.inventory_movements to authenticated;

-- A cancel can't be undone, and a cancelled movement never changes.
create function public.inventory_cancelled_stays()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '23514', message = 'This movement was cancelled, so it can''t be changed.';
end;
$$;
create trigger inventory_cancelled_stays before update on public.inventory_movements
  for each row when (old.cancelled_at is not null) execute function public.inventory_cancelled_stays();

-- INV-9: the count lock covers a cancel too.
drop trigger inventory_movement_unchanged_after_count on public.inventory_movements;
create trigger inventory_movement_unchanged_after_count before update of moved_on, cancelled_at on public.inventory_movements
  for each row when (old.moved_on is distinct from new.moved_on or old.cancelled_at is distinct from new.cancelled_at)
  execute function public.inventory_unchanged_after_count();

-- INV-2: a cancelled movement adds nothing to a balance.
create or replace view public.inventory_balances with (security_invoker = true) as
  select i.id as item_id,
    coalesce(sum(case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end), 0)::numeric(12, 2) as balance
  from public.inventory_items i
  left join (public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id and m.cancelled_at is null)
    on l.item_id = i.id
  group by i.id;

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
  -- The running balance in stock card order (INV-8), from this movement's date on, cancelled movements left out.
  -- Same-time rows put stock coming in first.
  select min(run) filter (where x.moved_on >= moved.moved_on), sum(signed) into lowest, final from (
    select m.moved_on, s.signed,
      sum(s.signed) over (order by m.moved_on, m.recorded_at, s.signed desc rows unbounded preceding) as run
    from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    cross join lateral (select case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end as signed) s
    where l.item_id = new.item_id and m.cancelled_at is null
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

-- INV-2, INV-9: a changed date or a cancel keeps every balance at 0 or more on every date.
create or replace function public.inventory_date_keeps_balance()
returns trigger language plpgsql set search_path = '' as $$
declare
  low record;
begin
  select concat_ws(' ', i.name, i.size) as name, x.moved_on into low from (
    select l.item_id, m.moved_on,
      sum(s.signed) over (partition by l.item_id order by m.moved_on, m.recorded_at, s.signed desc rows unbounded preceding) as run
    from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    cross join lateral (select case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end as signed) s
    where l.item_id in (select item_id from public.inventory_movement_lines where movement_id = new.id) and m.cancelled_at is null
  ) x join public.inventory_items i on i.id = x.item_id
  where x.run < 0 order by x.moved_on limit 1;
  if found and new.cancelled_at is not null then
    raise exception using errcode = '23514', message = format('Cancelling this leaves %s below 0 on %s. Cancel or change what took that stock first.',
      low.name, to_char(low.moved_on, 'Mon FMDD, YYYY'));
  elsif found then
    raise exception using errcode = '23514', message = format('This date leaves %s below 0 on %s. Choose another date.',
      low.name, to_char(low.moved_on, 'Mon FMDD, YYYY'));
  end if;
  return null;
end;
$$;
drop trigger inventory_date_keeps_balance on public.inventory_movements;
create trigger inventory_date_keeps_balance after update of moved_on, cancelled_at on public.inventory_movements
  for each row execute function public.inventory_date_keeps_balance();

-- INV-7: a cancelled return takes nothing back.
create or replace function public.inventory_return_within_source()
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
      when m.kind in ('Receipt', 'Release') then new.movement_id end;
  if not found then return null; end if;
  back_kind := case source.kind when 'Receipt' then 'Return to supplier' when 'Release' then 'Return from job' end;
  if m.kind in ('Return to supplier', 'Return from job') and m.kind is distinct from back_kind then
    raise exception using errcode = '23514', message = 'A return to supplier needs its receipt, and a return from job its release.';
  end if;

  select coalesce(sum(quantity), 0) into sent from public.inventory_movement_lines
    where movement_id = source.id and item_id = new.item_id;
  select coalesce(sum(l.quantity), 0) into back from public.inventory_movement_lines l
    join public.inventory_movements r on r.id = l.movement_id
    where r.linked_id = source.id and r.kind = back_kind and l.item_id = new.item_id and r.cancelled_at is null;
  if back <= sent then return null; end if;

  select concat_ws(' ', i.name, i.size) as name, i.unit into item from public.inventory_items i where i.id = new.item_id;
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

create or replace function public.inventory_return_after_source()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select from public.inventory_movements s where s.id = new.linked_id and s.moved_on > new.moved_on)
    or exists (select from public.inventory_movements r where r.linked_id = new.id and r.moved_on < new.moved_on and r.cancelled_at is null) then
    raise exception using errcode = '23514', message = 'A return can''t be dated before its receipt or release. Choose another date.';
  end if;
  return null;
end;
$$;

-- INV-7: nothing comes back on a cancelled receipt or release.
create or replace function public.inventory_record_return(p_id uuid, p_linked uuid, p_date date, p_reason text, p_photo text, p_lines jsonb)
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
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception using errcode = '23514', message = 'Enter a quantity for at least one item.';
  end if;
  -- Locks every item in one order, like the other write functions, before reading the receipt or release,
  -- so a cancel at the same time is seen.
  perform 1 from public.inventory_items
    where id in (select x.item from jsonb_to_recordset(p_lines) as x(item uuid)) order by id for update;
  select id, kind, stockroom, moved_on, cancelled_at into source from public.inventory_movements where id = p_linked and kind in ('Receipt', 'Release');
  if not found then
    raise exception using errcode = '23514', message = 'Choose the receipt or release the stock came on.';
  end if;
  if source.cancelled_at is not null then
    raise exception using errcode = '23514', message = format('This %s was cancelled, so nothing can come back on it.', lower(source.kind::text));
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

-- INV-11: a cancelled movement counts for nothing, so it doesn't restart the 2% window or end an item's untouched state.
create or replace function public.inventory_save_count(p_id uuid, p_item uuid, p_counted numeric)
returns public.inventory_count_state language plpgsql security definer set search_path = '' as $$
declare
  room public.inventory_stockroom;
  before numeric;
  opening boolean;
  since timestamptz;
  earlier numeric;
  base numeric;
  diff numeric;
  outcome public.inventory_count_state;
  adjustment uuid;
begin
  perform public.inventory_require('create');
  select k.state into outcome from public.inventory_counts k where k.id = p_id;
  if found then return outcome; end if;
  if p_counted is null or p_counted < 0 or p_counted <> round(p_counted, 2) then
    raise exception using errcode = '23514', message = 'Enter the quantity on the shelf: 0 or more, with up to 2 decimals.';
  end if;
  -- Locks the item, so a movement or another count waits for this one.
  select c.stockroom into room from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
    where i.id = p_item and i.archived_at is null for update of i;
  if room is null then
    raise exception using errcode = '23514', message = 'This item is archived or unavailable. Refresh the page.';
  end if;
  if exists (select from public.inventory_counts k where k.item_id = p_item and k.state = 'waiting') then
    raise exception using errcode = '23514', message = 'This item has a count waiting for approval.';
  end if;

  select b.balance into before from public.inventory_balances b where b.item_id = p_item;
  opening := not exists (select from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
      where l.item_id = p_item and m.cancelled_at is null)
    and not exists (select from public.inventory_counts k where k.item_id = p_item);

  -- The last movement nobody had to approve is a count difference applied at once; anything else starts a new run.
  select max(m.recorded_at) into since from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    where l.item_id = p_item and m.cancelled_at is null and not exists (
      select from public.inventory_counts k where k.movement_id = m.id and k.decided_by is null and m.reason = 'Count difference');
  select coalesce(sum(k.counted - k.balance), 0) into earlier from public.inventory_counts k
    join public.inventory_movements m on m.id = k.movement_id
    where k.item_id = p_item and k.state = 'applied' and k.decided_by is null and m.reason = 'Count difference'
      and (since is null or k.counted_at >= since);
  base := before - earlier;

  diff := p_counted - before;
  outcome := case when opening or diff = 0 or (base > 0 and abs(earlier + diff) <= base * 0.02) then 'applied' else 'waiting' end;

  if outcome = 'applied' and diff <> 0 then
    adjustment := gen_random_uuid();
    insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, reason)
      values (adjustment, 'Adjustment', room, (now() at time zone 'Asia/Manila')::date, auth.uid(),
        case when opening then 'Opening balance' else 'Count difference' end);
    insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
      values (gen_random_uuid(), adjustment, p_item, diff);
  end if;
  insert into public.inventory_counts (id, item_id, counted, balance, counted_by, state, movement_id)
    values (p_id, p_item, p_counted, before, auth.uid(), outcome, adjustment);
  return outcome;
end;
$$;

-- INV-9: a cancelled movement can't be changed. The guard trigger covers the movement; this covers its lines.
create or replace function public.inventory_change_movement(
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

-- INV-7, INV-9: cancels a movement of any kind but a count's adjustment. The triggers refuse it under the
-- count lock or when a balance would go below 0 on any date, and log it.
create function public.inventory_cancel_movement(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  why text := nullif(btrim(p_reason), '');
  m record;
begin
  perform public.inventory_require('edit');
  -- Locks the movement's items in one order, like the other write functions, then the movement.
  perform 1 from public.inventory_items
    where id in (select item_id from public.inventory_movement_lines where movement_id = p_id) order by id for update;
  select * into m from public.inventory_movements where id = p_id for update;
  if not found then
    raise exception using errcode = '23514', message = 'This movement is unavailable. Refresh the page.';
  end if;
  if m.cancelled_at is not null then
    raise exception using errcode = '23514', message = 'Someone already cancelled this. Refresh the page.';
  end if;
  if exists (select from public.inventory_counts where movement_id = p_id) then
    raise exception using errcode = '23514', message = 'A count made this adjustment, so it can''t be cancelled. Count the item again to fix it.';
  end if;
  if exists (select from public.inventory_movements r where r.linked_id = p_id and r.cancelled_at is null) then
    raise exception using errcode = '23514', message = 'Stock came back on this. Cancel the return first.';
  end if;
  if why is null then
    raise exception using errcode = '23514', message = 'Enter why this is cancelled.';
  end if;
  if char_length(why) > 200 then
    raise exception using errcode = '23514', message = 'Keep the reason under 200 characters.';
  end if;
  update public.inventory_movements set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = why where id = p_id;
end;
$$;

-- INV-8: each line with whether it was cancelled, why, by whom and when, whether a count locks its movement,
-- and whether a return not cancelled is linked to it, so the stock card offers Cancel only while it's allowed.
drop function public.inventory_stock_card(uuid);
create function public.inventory_stock_card(p_item uuid)
returns table (
  line_id uuid, movement_id uuid, kind public.inventory_movement_kind, moved_on date, recorded_at timestamptz, quantity numeric,
  line_total numeric, supplier text, proof_kind public.inventory_proof_kind, proof_number text, photo_path text,
  recorded_by text, employee text, job_order_number text, reason text,
  cancelled_at timestamptz, cancelled_by text, cancel_reason text, locked boolean, returned boolean
)
language sql stable security definer set search_path = '' as $$
  select l.id, m.id, m.kind, m.moved_on, m.recorded_at,
    case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end,
    l.line_total, s.name, coalesce(m.proof_kind, src.proof_kind), coalesce(m.proof_number, src.proof_number), m.photo_path,
    a.display_name, e.first_name || ' ' || e.last_name, coalesce(m.job_order_number, src.job_order_number), m.reason,
    m.cancelled_at, c.display_name, m.cancel_reason,
    exists (select from public.inventory_movement_lines x
      join public.inventory_counts k on k.item_id = x.item_id and k.state <> 'refused' and k.counted_at > m.recorded_at
      where x.movement_id = m.id),
    exists (select from public.inventory_movements r where r.linked_id = m.id and r.cancelled_at is null)
  from public.inventory_movement_lines l
  join public.inventory_movements m on m.id = l.movement_id
  left join public.inventory_movements src on src.id = m.linked_id
  left join public.inventory_suppliers s on s.id = coalesce(m.supplier_id, src.supplier_id)
  left join public.admin_accounts a on a.user_id = m.recorded_by
  left join public.admin_accounts c on c.user_id = m.cancelled_by
  left join public.employees e on e.id = coalesce(m.employee_id, src.employee_id)
  where l.item_id = p_item and public.has_permission('inventory', 'view');
$$;

-- INV-8: a cancel is logged, but it isn't a change: the stock card shows it on the cancelled row instead.
create or replace function public.inventory_stock_card_changes(p_item uuid default null)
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
  where public.has_permission('inventory', 'view') and not c.old ? 'cancelled_at'
    and (p_item is null or (c.movement_id in (select x.movement_id from public.inventory_movement_lines x where x.item_id = p_item)
      and (c.line_id is null or l.item_id = p_item)));
$$;

revoke execute on function public.inventory_cancelled_stays from public, anon, authenticated;
revoke execute on function public.inventory_cancel_movement, public.inventory_stock_card from public, anon;
grant execute on function public.inventory_cancel_movement, public.inventory_stock_card to authenticated;
