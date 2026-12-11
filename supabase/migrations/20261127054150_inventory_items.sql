-- INV-3, INV-4: stockrooms, categories and items. Movement tables start empty
-- so the balance view exists from the start; their write functions come later.
create type public.inventory_stockroom as enum ('Office', 'Materials');
create type public.inventory_movement_kind as enum (
  'Receipt', 'Issue', 'Adjustment', 'Return to supplier', 'Write-off', 'Return from job'
);

-- Each category belongs to exactly one stockroom (INV-3). Fixed data, no write grants.
create table public.inventory_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  stockroom public.inventory_stockroom not null,
  position smallint not null unique
);
insert into public.inventory_categories (name, stockroom, position) values
  ('Office Supplies', 'Office', 1),
  ('Modular', 'Materials', 2),
  ('Plastic', 'Materials', 3),
  ('Seaming', 'Materials', 4),
  ('Printing', 'Materials', 5),
  ('Tarp', 'Materials', 6),
  ('Bolts', 'Materials', 7),
  ('Acrylic', 'Materials', 8),
  ('Box', 'Materials', 9);

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.inventory_categories(id),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  unit text not null check (char_length(btrim(unit)) between 1 and 40),
  archived_at timestamptz
);
-- The same name twice is always a mistake; similar names are only warned about (INV-4).
create unique index inventory_items_name on public.inventory_items (lower(btrim(name)));
create index inventory_items_category on public.inventory_items (category_id);

create table public.inventory_movements (
  id uuid primary key,
  kind public.inventory_movement_kind not null,
  stockroom public.inventory_stockroom not null,
  moved_on date not null,
  recorded_by uuid not null references auth.users(id),
  recorded_at timestamptz not null default now()
);

-- Quantities are positive and the kind gives the direction; an adjustment's is signed.
create table public.inventory_movement_lines (
  id uuid primary key,
  movement_id uuid not null references public.inventory_movements(id),
  item_id uuid not null references public.inventory_items(id),
  quantity numeric(12, 2) not null check (quantity <> 0),
  line_total numeric(12, 2) check (line_total >= 0)
);
create index inventory_movement_lines_item on public.inventory_movement_lines (item_id);
create index inventory_movement_lines_movement on public.inventory_movement_lines (movement_id);

alter table public.inventory_categories enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.inventory_movement_lines enable row level security;
revoke all on public.inventory_categories, public.inventory_items, public.inventory_movements,
  public.inventory_movement_lines from public, anon, authenticated;
grant select on public.inventory_categories, public.inventory_items, public.inventory_movements,
  public.inventory_movement_lines to authenticated;
-- INV-4: Create adds an item; Edit renames, archives and restores it. No deletes.
grant insert (category_id, name, unit) on public.inventory_items to authenticated;
grant update (name, archived_at) on public.inventory_items to authenticated;

create policy inventory_categories_view on public.inventory_categories for select to authenticated
  using ((select public.has_permission('inventory', 'view')));
create policy inventory_items_view on public.inventory_items for select to authenticated
  using ((select public.has_permission('inventory', 'view')));
create policy inventory_items_create on public.inventory_items for insert to authenticated
  with check ((select public.has_permission('inventory', 'create')));
create policy inventory_items_edit on public.inventory_items for update to authenticated
  using ((select public.has_permission('inventory', 'edit')))
  with check ((select public.has_permission('inventory', 'edit')));
create policy inventory_movements_view on public.inventory_movements for select to authenticated
  using ((select public.has_permission('inventory', 'view')));
create policy inventory_movement_lines_view on public.inventory_movement_lines for select to authenticated
  using ((select public.has_permission('inventory', 'view')));

-- INV-2: the balance is worked out from the movement lines, never stored.
create view public.inventory_balances with (security_invoker = true) as
  select i.id as item_id,
    coalesce(sum(case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end), 0)::numeric(12, 2) as balance
  from public.inventory_items i
  left join public.inventory_movement_lines l on l.item_id = i.id
  left join public.inventory_movements m on m.id = l.movement_id
  group by i.id;
revoke all on public.inventory_balances from public, anon, authenticated;
grant select on public.inventory_balances to authenticated;
