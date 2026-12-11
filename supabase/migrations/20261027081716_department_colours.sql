-- Department colours (REC-2, workspace redesign 2026-10-27). Each department
-- stores one of 8 brand swatches; the screen draws its tag from it.

alter table public.departments add column colour text;

-- Existing departments take the swatches in name order.
update public.departments d
set colour = (array['navy', 'brick', 'plum', 'stone', 'steel', 'sand', 'wine', 'slate'])[((n - 1) % 8) + 1]
from (select id, row_number() over (order by lower(name)) as n from public.departments) o
where o.id = d.id;

-- A new department gets the first swatch no active department uses, or else
-- the one used least. Security definer so it counts every department, not
-- only the ones the inserting admin can see.
create function public.next_department_colour() returns text
language sql volatile security definer set search_path = '' as $$
  select s.colour
  from unnest(array['navy', 'brick', 'plum', 'stone', 'steel', 'sand', 'wine', 'slate'])
    with ordinality as s(colour, pos)
  left join public.departments d on d.colour = s.colour and d.archived_at is null
  group by s.colour, s.pos
  order by count(d.id), s.pos
  limit 1
$$;

alter table public.departments
  alter column colour set default public.next_department_colour(),
  alter column colour set not null,
  add constraint departments_colour_swatch
    check (colour in ('navy', 'brick', 'plum', 'stone', 'steel', 'sand', 'wine', 'slate'));
