-- INV-9: changing a movement until its item's next count, the change log and adjustments.

-- Each change keeps only the old values of the columns it changed.
create table public.inventory_changes (
  id bigint generated always as identity primary key,
  movement_id uuid not null references public.inventory_movements(id),
  line_id uuid references public.inventory_movement_lines(id),
  old jsonb not null,
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now()
);
create index inventory_changes_movement on public.inventory_changes (movement_id);
alter table public.inventory_changes enable row level security;
revoke all on public.inventory_changes from public, anon, authenticated;
grant select on public.inventory_changes to authenticated;
create policy inventory_changes_view on public.inventory_changes for select to authenticated
  using ((select public.has_permission('inventory', 'view')));

-- Guard trigger: a movement or line is fixed once an item on it has a count
-- (applied or waiting) saved after the movement was recorded.
create function public.inventory_unchanged_after_count()
returns trigger language plpgsql set search_path = '' as $$
declare
  movement uuid := coalesce((to_jsonb(old) ->> 'movement_id')::uuid, old.id);
  line uuid := case when tg_table_name = 'inventory_movement_lines' then old.id end;
  counted record;
begin
  select i.name, k.counted_at into counted
  from public.inventory_movements m
  join public.inventory_movement_lines l on l.movement_id = m.id
  join public.inventory_counts k on k.item_id = l.item_id and k.state <> 'refused' and k.counted_at > m.recorded_at
  join public.inventory_items i on i.id = l.item_id
  where m.id = movement and (line is null or l.id = line)
  order by k.counted_at limit 1;
  if found then
    raise exception using errcode = '23514', message = format(
      'This movement is locked: %s was counted on %s. Record an adjustment instead.',
      counted.name, to_char(counted.counted_at at time zone 'Asia/Manila', 'Mon FMDD, YYYY'));
  end if;
  return new;
end;
$$;
create trigger inventory_movement_unchanged_after_count before update on public.inventory_movements
  for each row execute function public.inventory_unchanged_after_count();
create trigger inventory_line_unchanged_after_count before update on public.inventory_movement_lines
  for each row execute function public.inventory_unchanged_after_count();

-- Every change writes the old values to the change log, whoever writes it.
create function public.inventory_log_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  changed jsonb;
begin
  select jsonb_object_agg(o.key, o.value) into changed
    from jsonb_each(to_jsonb(old)) o where to_jsonb(new) -> o.key is distinct from o.value;
  if changed is not null then
    insert into public.inventory_changes (movement_id, line_id, old, changed_by)
      values (coalesce((to_jsonb(old) ->> 'movement_id')::uuid, old.id),
        case when tg_table_name = 'inventory_movement_lines' then old.id end, changed, auth.uid());
  end if;
  return null;
end;
$$;
create trigger inventory_movement_log_change after update on public.inventory_movements
  for each row execute function public.inventory_log_change();
create trigger inventory_line_log_change after update on public.inventory_movement_lines
  for each row execute function public.inventory_log_change();

-- INV-2: a new date can't leave any of the movement's items below 0 on any date.
create function public.inventory_date_keeps_balance()
returns trigger language plpgsql set search_path = '' as $$
declare
  low record;
begin
  select i.name, x.moved_on into low from (
    select l.item_id, m.moved_on,
      sum(s.signed) over (partition by l.item_id order by m.moved_on, m.recorded_at, s.signed desc rows unbounded preceding) as run
    from public.inventory_movement_lines l join public.inventory_movements m on m.id = l.movement_id
    cross join lateral (select case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end as signed) s
    where l.item_id in (select item_id from public.inventory_movement_lines where movement_id = new.id)
  ) x join public.inventory_items i on i.id = x.item_id
  where x.run < 0 order by x.moved_on limit 1;
  if found then
    raise exception using errcode = '23514', message = format('This date leaves %s below 0 on %s. Choose another date.',
      low.name, to_char(low.moved_on, 'Mon FMDD, YYYY'));
  end if;
  return null;
end;
$$;
create trigger inventory_date_keeps_balance after update of moved_on on public.inventory_movements
  for each row execute function public.inventory_date_keeps_balance();

-- INV-9: Inventory Edit changes a movement's date, employee, job order number,
-- proof number, photo and line quantities and totals. p_photo null keeps the
-- photo. p_lines: [{ id, quantity, total }]. The triggers lock, log and check balances.
create function public.inventory_change_movement(
  p_id uuid, p_date date, p_employee uuid, p_job_order text, p_proof_number text, p_photo text, p_lines jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m record;
  l record;
  employee uuid;
  job text;
  proof text;
begin
  perform public.inventory_require('edit');
  select * into m from public.inventory_movements where id = p_id;
  if not found then
    raise exception using errcode = '23514', message = 'This movement is unavailable. Refresh the page.';
  end if;
  if exists (select from public.inventory_counts where movement_id = p_id) then
    raise exception using errcode = '23514', message = 'A count made this adjustment, so it can''t be changed. Record an adjustment instead.';
  end if;
  -- Locks the movement's items in one order, like the other write functions.
  perform 1 from public.inventory_items
    where id in (select item_id from public.inventory_movement_lines where movement_id = p_id) order by id for update;

  if p_date is null or p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Enter a date on or before today.';
  end if;
  employee := case when m.kind in ('Receipt', 'Issue') then p_employee end;
  if employee is distinct from m.employee_id
    and not exists (select from public.employees where id = employee and archived_at is null and status <> 'separated') then
    raise exception using errcode = '23514', message = 'Choose an active employee.';
  end if;
  job := case when m.kind = 'Issue' and m.stockroom = 'Materials' then nullif(btrim(p_job_order), '') end;
  if m.kind = 'Issue' and m.stockroom = 'Materials' and job is null then
    raise exception using errcode = '23514', message = 'Enter the job order number.';
  end if;
  proof := case when m.kind = 'Receipt' then nullif(btrim(p_proof_number), '') end;
  if m.kind = 'Receipt' and proof is null then
    raise exception using errcode = '23514', message = 'Enter the proof of purchase number.';
  end if;
  if p_photo is not null and p_photo is distinct from m.photo_path then perform public.inventory_check_file(p_photo); end if;

  -- Only what changed is written, so an unchanged locked movement isn't refused.
  update public.inventory_movements set moved_on = p_date, employee_id = employee, job_order_number = job,
    proof_number = proof, photo_path = coalesce(p_photo, photo_path)
    where id = p_id and (moved_on, employee_id, job_order_number, proof_number, photo_path)
      is distinct from (p_date, employee, job, proof, coalesce(p_photo, m.photo_path));

  for l in select * from jsonb_to_recordset(coalesce(p_lines, '[]')) as x(id uuid, quantity numeric, total numeric) loop
    if l.quantity is null or l.quantity <> round(l.quantity, 2) or (case when m.kind = 'Adjustment' then l.quantity = 0 else l.quantity <= 0 end) then
      raise exception using errcode = '23514', message = 'Enter every quantity with up to 2 decimals, above 0 (an adjustment''s can be below 0).';
    end if;
    if m.kind = 'Receipt' and (l.total is null or l.total < 0) then
      raise exception using errcode = '23514', message = 'Enter a line total for every line.';
    end if;
    update public.inventory_movement_lines set quantity = l.quantity, line_total = case when m.kind = 'Receipt' then l.total end
      where id = l.id and movement_id = p_id
        and (quantity, line_total) is distinct from (l.quantity, case when m.kind = 'Receipt' then l.total end);
  end loop;
end;
$$;

-- INV-9: Inventory Create records an adjustment with a reason. The quantity is signed.
create function public.inventory_record_adjustment(p_id uuid, p_item uuid, p_date date, p_quantity numeric, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  room public.inventory_stockroom;
begin
  perform public.inventory_require('create');
  if exists (select from public.inventory_movements where id = p_id) then return; end if;
  if p_date is null or p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Enter an adjustment date on or before today.';
  end if;
  if p_quantity is null or p_quantity = 0 or p_quantity <> round(p_quantity, 2) then
    raise exception using errcode = '23514', message = 'Enter a quantity other than 0, with up to 2 decimals.';
  end if;
  if nullif(btrim(p_reason), '') is null or char_length(btrim(p_reason)) > 200 then
    raise exception using errcode = '23514', message = 'Enter the reason, up to 200 characters.';
  end if;
  select c.stockroom into room from public.inventory_items i join public.inventory_categories c on c.id = i.category_id
    where i.id = p_item and i.archived_at is null for update of i;
  if room is null then
    raise exception using errcode = '23514', message = 'This item is archived or unavailable. Refresh the page.';
  end if;
  insert into public.inventory_movements (id, kind, stockroom, moved_on, recorded_by, reason)
    values (p_id, 'Adjustment', room, p_date, auth.uid(), btrim(p_reason));
  insert into public.inventory_movement_lines (id, movement_id, item_id, quantity)
    values (gen_random_uuid(), p_id, p_item, p_quantity);
end;
$$;

-- INV-8, INV-9: an item's movement changes with the names the stock card shows.
create function public.inventory_stock_card_changes(p_item uuid)
returns table (movement_id uuid, line_id uuid, old jsonb, changed_by text, changed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.movement_id, c.line_id,
    case when c.old ? 'employee_id' then (c.old - 'employee_id') || jsonb_build_object('employee',
      (select e.first_name || ' ' || e.last_name from public.employees e where e.id = (c.old ->> 'employee_id')::uuid))
    else c.old end,
    a.display_name, c.changed_at
  from public.inventory_changes c
  left join public.admin_accounts a on a.user_id = c.changed_by
  where public.has_permission('inventory', 'view')
    and c.movement_id in (select l.movement_id from public.inventory_movement_lines l where l.item_id = p_item)
    and (c.line_id is null or c.line_id in (select l.id from public.inventory_movement_lines l where l.item_id = p_item));
$$;

-- Inventory Edit lists employees too, to change who received or took stock.
create or replace function public.inventory_employees()
returns table (id uuid, name text) language sql stable security definer set search_path = '' as $$
  select e.id, e.last_name || ', ' || e.first_name from public.employees e
  where e.archived_at is null and e.status <> 'separated'
    and (public.has_permission('inventory', 'create') or public.has_permission('inventory', 'edit'))
  order by e.last_name, e.first_name;
$$;

-- Inventory Edit uploads a replacement photo. A replaced photo stays readable from the change log.
drop policy inventory_files_upload on storage.objects;
create policy inventory_files_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'inventory'
  and (select public.has_permission('inventory', 'view'))
  and ((select public.has_permission('inventory', 'create')) or (select public.has_permission('inventory', 'edit')))
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and name ~ '^movements/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
);
drop policy inventory_files_view on storage.objects;
create policy inventory_files_view on storage.objects for select to authenticated using (
  bucket_id = 'inventory' and (select public.has_permission('inventory', 'view'))
  and (exists (select from public.inventory_movements m where m.photo_path = storage.objects.name)
    or exists (select from public.inventory_changes c where c.old ->> 'photo_path' = storage.objects.name))
);

revoke execute on function public.inventory_unchanged_after_count, public.inventory_log_change,
  public.inventory_date_keeps_balance from public, anon, authenticated;
revoke execute on function public.inventory_change_movement, public.inventory_record_adjustment,
  public.inventory_stock_card_changes from public, anon;
grant execute on function public.inventory_change_movement, public.inventory_record_adjustment,
  public.inventory_stock_card_changes to authenticated;
