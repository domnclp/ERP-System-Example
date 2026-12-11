create type public.equipment_category as enum (
  'Vehicle', 'Printer', 'Computer', 'Air conditioner', 'Generator set', 'Welding machine'
);
create type public.maintenance_work as enum ('Repair', 'Scheduled maintenance');

create table public.maintenance_equipment (
  id uuid primary key,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  category public.equipment_category not null,
  model text check (char_length(model) <= 120),
  identifier text check (char_length(identifier) <= 120),
  location text check (char_length(location) <= 120),
  next_due date,
  photo_path text,
  out_of_service boolean not null default false,
  archived_at timestamptz
);

create table public.maintenance_service (
  id uuid primary key,
  equipment_id uuid not null references public.maintenance_equipment(id),
  work public.maintenance_work not null,
  completed_on date not null,
  description text not null check (char_length(btrim(description)) between 1 and 2000),
  shop text check (char_length(shop) <= 120),
  cost numeric(12, 2) check (cost >= 0 and cost < 10000000000),
  unique (equipment_id, id)
);
create index maintenance_service_equipment on public.maintenance_service(equipment_id, completed_on desc);

create table public.maintenance_problems (
  id uuid primary key,
  equipment_id uuid not null references public.maintenance_equipment(id),
  description text not null check (char_length(btrim(description)) between 1 and 2000),
  reported_at timestamptz not null default now(),
  service_id uuid,
  close_reason text check (char_length(btrim(close_reason)) between 1 and 2000),
  foreign key (equipment_id, service_id) references public.maintenance_service(equipment_id, id),
  check (service_id is null or close_reason is null)
);
create index maintenance_problems_equipment on public.maintenance_problems(equipment_id);

create table public.maintenance_receipts (
  id uuid primary key,
  service_id uuid not null references public.maintenance_service(id),
  name text not null check (char_length(btrim(name)) between 1 and 255),
  file_path text not null unique
);
create index maintenance_receipts_service on public.maintenance_receipts(service_id);
create index maintenance_equipment_photo on public.maintenance_equipment(photo_path) where photo_path is not null;

alter table public.maintenance_equipment enable row level security;
alter table public.maintenance_service enable row level security;
alter table public.maintenance_problems enable row level security;
alter table public.maintenance_receipts enable row level security;
revoke all on public.maintenance_equipment, public.maintenance_service, public.maintenance_problems,
  public.maintenance_receipts from public, anon, authenticated;
grant select on public.maintenance_equipment, public.maintenance_service, public.maintenance_problems,
  public.maintenance_receipts to authenticated;

create policy maintenance_equipment_view on public.maintenance_equipment for select to authenticated
  using ((select public.has_permission('maintenance', 'view')));
create policy maintenance_service_view on public.maintenance_service for select to authenticated
  using ((select public.has_permission('maintenance', 'view')));
create policy maintenance_problems_view on public.maintenance_problems for select to authenticated
  using ((select public.has_permission('maintenance', 'view')));
create policy maintenance_receipts_view on public.maintenance_receipts for select to authenticated
  using ((select public.has_permission('maintenance', 'view')));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('maintenance', 'maintenance', false, 6291456, array['image/jpeg','image/png','image/webp','application/pdf']);

create policy maintenance_files_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'maintenance' and (select public.has_permission('maintenance', 'view'))
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and (
    (name ~ '^photos/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
      and ((select public.has_permission('maintenance', 'create')) or (select public.has_permission('maintenance', 'edit'))))
    or (name ~ '^receipts/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
      and (select public.has_permission('maintenance', 'edit')))
  )
);
create policy maintenance_files_view on storage.objects for select to authenticated using (
  bucket_id = 'maintenance' and (select public.has_permission('maintenance', 'view')) and (
    exists (select from public.maintenance_equipment e where e.photo_path = storage.objects.name)
    or exists (select from public.maintenance_receipts r where r.file_path = storage.objects.name)
  )
);

-- These helpers run only inside the write functions. All writes lock the unit first.
create function public.maintenance_require(p_action public.app_action)
returns void language plpgsql set search_path = '' as $$
begin
  if not public.has_permission('maintenance', 'view') or not public.has_permission('maintenance', p_action) then
    raise exception using errcode = '42501', message = 'You do not have permission to make this Maintenance change.';
  end if;
end;
$$;

create function public.maintenance_lock_active(p_id uuid)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.maintenance_equipment where id = p_id and archived_at is null for update;
  if not found then
    raise exception using errcode = '23514', message = 'This equipment is unavailable. Refresh the page and try again.';
  end if;
end;
$$;

create function public.maintenance_check_file(p_path text, p_kind text)
returns void language plpgsql set search_path = '' as $$
begin
  if not exists (
    select from storage.objects o where o.bucket_id = 'maintenance' and o.name = p_path
      and (storage.foldername(o.name))[1] = p_kind
      and (storage.foldername(o.name))[2] = (select auth.uid())::text
      and (
        o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp')
        or (p_kind = 'receipts' and o.metadata->>'mimetype' = 'application/pdf')
      )
  ) then
    raise exception using errcode = '23514', message = 'The file could not be verified. Choose the file again.';
  end if;
end;
$$;

-- MAINT-3, MAINT-4, MAINT-5, MAINT-12.
create function public.maintenance_save_equipment(
  p_id uuid, p_create boolean, p_name text, p_category public.equipment_category,
  p_model text, p_identifier text, p_location text, p_due date, p_photo text, p_change_photo boolean
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.maintenance_require(case when p_create then 'create' else 'edit' end::public.app_action);
  if p_photo is not null then
    perform public.maintenance_check_file(p_photo, 'photos');
  end if;
  if p_create then
    insert into public.maintenance_equipment (id, name, category, model, identifier, location, next_due, photo_path)
    values (p_id, p_name, p_category, p_model, p_identifier, p_location, p_due, p_photo)
    on conflict (id) do nothing;
  else
    perform public.maintenance_lock_active(p_id);
    update public.maintenance_equipment
    set name = p_name, category = p_category, model = p_model, identifier = p_identifier, location = p_location,
        photo_path = case when p_change_photo then p_photo else photo_path end
    where id = p_id;
  end if;
end;
$$;

create function public.maintenance_change_photo(p_id uuid, p_photo text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.maintenance_require('edit');
  perform public.maintenance_lock_active(p_id);
  if p_photo is not null then
    perform public.maintenance_check_file(p_photo, 'photos');
  end if;
  update public.maintenance_equipment set photo_path = p_photo where id = p_id;
end;
$$;

-- MAINT-8 and MAINT-10. Archiving and restoring have their own permission.
create function public.maintenance_set_state(p_id uuid, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_state in ('archive', 'restore') then
    perform public.maintenance_require('delete');
    update public.maintenance_equipment
      set archived_at = case when p_state = 'archive' then coalesce(archived_at, now()) end
      where id = p_id;
  elsif p_state in ('out', 'in') then
    perform public.maintenance_require('edit');
    perform public.maintenance_lock_active(p_id);
    update public.maintenance_equipment set out_of_service = (p_state = 'out') where id = p_id;
  else
    raise exception using errcode = '23514', message = 'Choose a valid equipment status.';
  end if;
end;
$$;

create function public.maintenance_report(p_equipment uuid, p_id uuid, p_description text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.maintenance_require('create');
  perform public.maintenance_lock_active(p_equipment);
  insert into public.maintenance_problems (id, equipment_id, description)
    values (p_id, p_equipment, p_description) on conflict (id) do nothing;
end;
$$;

create function public.maintenance_close_report(p_equipment uuid, p_problem uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.maintenance_require('edit');
  perform public.maintenance_lock_active(p_equipment);
  if nullif(btrim(p_reason), '') is null then
    raise exception using errcode = '23514', message = 'Enter a reason for closing the report.';
  end if;
  update public.maintenance_problems set close_reason = p_reason
    where id = p_problem and equipment_id = p_equipment and service_id is null and close_reason is null;
  if not found then
    raise exception using errcode = '23514', message = 'This report is already closed or unavailable. Refresh the page.';
  end if;
end;
$$;

-- MAINT-5 through MAINT-7. The whole repair rolls back if a selected report changed.
create function public.maintenance_save_service(
  p_equipment uuid, p_id uuid, p_create boolean, p_work public.maintenance_work, p_date date,
  p_description text, p_shop text, p_cost numeric, p_due date, p_change_due boolean, p_fixed uuid[]
)
returns void language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  perform public.maintenance_require('edit');
  perform public.maintenance_lock_active(p_equipment);
  if p_date > (now() at time zone 'Asia/Manila')::date then
    raise exception using errcode = '23514', message = 'Enter a completion date on or before today.';
  end if;
  if not p_create then
    update public.maintenance_service set completed_on = p_date, description = p_description, shop = p_shop, cost = p_cost
      where id = p_id and equipment_id = p_equipment;
    if not found then
      raise exception using errcode = '23514', message = 'This service entry is unavailable. Refresh the page.';
    end if;
    return;
  end if;
  insert into public.maintenance_service (id, equipment_id, work, completed_on, description, shop, cost)
    values (p_id, p_equipment, p_work, p_date, p_description, p_shop, p_cost) on conflict (id) do nothing;
  if not found then return; end if;
  if p_work = 'Repair' then
    update public.maintenance_problems set service_id = p_id
      where equipment_id = p_equipment and id = any(p_fixed) and service_id is null and close_reason is null;
    get diagnostics changed = row_count;
    if changed <> coalesce(cardinality(p_fixed), 0) then
      raise exception using errcode = '23514', message = 'A selected report is already closed or belongs to other equipment. Refresh the page and select the reports again.';
    end if;
  elsif p_change_due then
    update public.maintenance_equipment set next_due = p_due where id = p_equipment;
  end if;
end;
$$;

-- MAINT-7. A replacement becomes visible only after the new upload is saved.
create function public.maintenance_save_receipts(p_equipment uuid, p_service uuid, p_replace uuid, p_previous text, p_files jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare f record;
begin
  perform public.maintenance_require('edit');
  perform public.maintenance_lock_active(p_equipment);
  if not exists (select from public.maintenance_service where id = p_service and equipment_id = p_equipment)
     or jsonb_array_length(p_files) < 1
     or (p_replace is not null and jsonb_array_length(p_files) <> 1) then
    raise exception using errcode = '23514', message = 'Choose receipts for an existing service entry.';
  end if;
  for f in select * from jsonb_to_recordset(p_files) as item(id uuid, name text, path text) loop
    perform public.maintenance_check_file(f.path, 'receipts');
    if p_replace is null then
      insert into public.maintenance_receipts (id, service_id, name, file_path)
        values (f.id, p_service, f.name, f.path) on conflict (id) do nothing;
    else
      update public.maintenance_receipts set name = f.name, file_path = f.path
        where id = p_replace and service_id = p_service and file_path in (p_previous, f.path);
      if not found then
        raise exception using errcode = '23514', message = 'This receipt has changed. Refresh the page and try again.';
      end if;
    end if;
  end loop;
end;
$$;

-- MAINT-2 and MAINT-9. The carousel needs only the current flags and dates.
create function public.maintenance_list()
returns table (
  id uuid, name text, category public.equipment_category, model text, identifier text, location text,
  next_due date, photo_path text, out_of_service boolean, archived_at timestamptz, needs_repair boolean, last_repair date
)
language sql stable set search_path = '' as $$
  select e.id, e.name, e.category, e.model, e.identifier, e.location, e.next_due, e.photo_path,
         e.out_of_service, e.archived_at,
         exists (select from public.maintenance_problems p where p.equipment_id = e.id and p.service_id is null and p.close_reason is null),
         (select max(s.completed_on) from public.maintenance_service s where s.equipment_id = e.id and s.work = 'Repair')
  from public.maintenance_equipment e;
$$;

revoke execute on function public.maintenance_require, public.maintenance_lock_active, public.maintenance_check_file
  from public, anon, authenticated;
revoke execute on function public.maintenance_save_equipment, public.maintenance_change_photo,
  public.maintenance_set_state, public.maintenance_report, public.maintenance_close_report,
  public.maintenance_save_service, public.maintenance_save_receipts, public.maintenance_list from public, anon;
grant execute on function public.maintenance_save_equipment, public.maintenance_change_photo,
  public.maintenance_set_state, public.maintenance_report, public.maintenance_close_report,
  public.maintenance_save_service, public.maintenance_save_receipts, public.maintenance_list to authenticated;
