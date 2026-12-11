-- Department colours move to the shared chart colours (REC-2, 2026-12-09).
-- Each old swatch maps to the nearest new one.
alter table public.departments drop constraint departments_colour_swatch;

update public.departments
set colour = case colour
  when 'navy' then 'indigo'
  when 'brick' then 'terracotta'
  when 'plum' then 'plum'
  when 'stone' then 'nutmeg'
  when 'steel' then 'steel'
  when 'sand' then 'saffron'
  when 'wine' then 'coral'
  when 'slate' then 'teal'
end;

alter table public.departments
  add constraint departments_colour_swatch
    check (colour in ('indigo', 'terracotta', 'teal', 'saffron', 'plum', 'coral', 'steel', 'nutmeg'));

-- A new department gets the first swatch no active department uses, or else
-- the one used least. Security definer so it counts every department.
create or replace function public.next_department_colour() returns text
language sql volatile security definer set search_path = '' as $$
  select s.colour
  from unnest(array['indigo', 'terracotta', 'teal', 'saffron', 'plum', 'coral', 'steel', 'nutmeg'])
    with ordinality as s(colour, pos)
  left join public.departments d on d.colour = s.colour and d.archived_at is null
  group by s.colour, s.pos
  order by count(d.id), s.pos
  limit 1
$$;
