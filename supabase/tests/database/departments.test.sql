-- Department colours (REC-2): the swatch check and the colour picked by default.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(6);

select is(
  (select count(*) from public.departments where colour is null), 0::bigint,
  'every department has a colour');

select throws_ok(
  $$ insert into public.departments (name, colour) values ('Test pink', 'pink') $$,
  '23514', null, 'a colour outside the 8 swatches is rejected');

select lives_ok(
  $$ insert into public.departments (name, colour) values ('Test chosen', 'coral') $$,
  'a chosen swatch is kept');
select is((select colour from public.departments where name = 'Test chosen'), 'coral', 'the chosen swatch is stored');

-- Leave only indigo and coral in use, once each besides Test chosen, so the first free swatch is terracotta.
update public.departments set archived_at = now() where name <> 'Test chosen' and archived_at is null;
insert into public.departments (name, colour) values ('Test indigo', 'indigo');
insert into public.departments (name) values ('Test auto');
select is((select colour from public.departments where name = 'Test auto'), 'terracotta', 'a new department gets the first unused swatch');

-- Every swatch in use once: the next one goes to the swatch used least, first in order.
insert into public.departments (name) values ('Test fill 1');
insert into public.departments (name) values ('Test fill 2');
insert into public.departments (name) values ('Test fill 3');
insert into public.departments (name) values ('Test fill 4');
insert into public.departments (name) values ('Test fill 5');
insert into public.departments (name) values ('Test least');
select is((select colour from public.departments where name = 'Test least'), 'indigo', 'with all 8 in use, the least used swatch is picked');

select * from finish();
rollback;
