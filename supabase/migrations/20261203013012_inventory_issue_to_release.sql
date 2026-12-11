-- The glossary calls a movement that takes stock out a Release (INV-6).
-- Views and check constraints keep the value by its id, so they follow the rename.
-- Function bodies are text, so each one that names an issue is redefined with
-- 'Release' and its messages say release. Names such as inventory_record_issue stay.
alter type public.inventory_movement_kind rename value 'Issue' to 'Release';

do $$
declare
  f oid;
  def text;
begin
  for f in
    select p.oid from pg_proc p
    where p.pronamespace = 'public'::regnamespace and (p.prosrc like '%''Issue''%' or p.prosrc ~ '\missues?\M')
  loop
    def := replace(pg_get_functiondef(f), '''Issue''', '''Release''');
    def := regexp_replace(def, '\man issue\M', 'a release', 'g');
    def := regexp_replace(def, '\missue(s?)\M', 'release\1', 'g');
    execute def;
  end loop;
end $$;
