-- Nobody calls a trigger function directly (security week ticket 02). Postgres doesn't
-- check execute when a trigger fires, so the triggers keep working. A new trigger function
-- revokes itself by name; security_baseline.test.sql fails if one forgets.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, authenticated', f);
  end loop;
end;
$$;
