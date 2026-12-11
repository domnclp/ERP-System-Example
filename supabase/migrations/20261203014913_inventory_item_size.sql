-- INV-4: an item's size is its own field, so "Bond paper" A4 and Long sit side by side.
-- Name plus size is unique; size is optional.
alter table public.inventory_items
  add column size text check (char_length(btrim(size)) between 1 and 40);
drop index public.inventory_items_name;
create unique index inventory_items_name on public.inventory_items (lower(btrim(name)), lower(btrim(coalesce(size, ''))));
grant insert (size) on public.inventory_items to authenticated;
grant update (size) on public.inventory_items to authenticated;

-- Messages and report lines name the item with its size. Function bodies are text,
-- so each inventory function that reads i.name is redefined with the size added.
-- The receipt adds a new item's size from its line.
do $$
declare
  f record;
  def text;
begin
  for f in
    select p.oid, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'inventory\_%' and p.prosrc like '%i.name,%'
  loop
    def := replace(pg_get_functiondef(f.oid), 'i.name,', 'concat_ws('' '', i.name, i.size) as name,');
    execute def;
  end loop;

  def := pg_get_functiondef('public.inventory_record_receipt'::regproc);
  def := replace(def, 'x(item uuid, name text, category uuid', 'x(item uuid, name text, size text, category uuid');
  def := replace(def, '(category_id, name, unit) values (l.category, btrim(l.name), btrim(l.unit))',
    '(category_id, name, size, unit) values (l.category, btrim(l.name), nullif(btrim(l.size), ''''), btrim(l.unit))');
  if def not like '%l.size%' or def not like '%size text%' then
    raise exception 'inventory_record_receipt did not take the size';
  end if;
  execute def;
end $$;
