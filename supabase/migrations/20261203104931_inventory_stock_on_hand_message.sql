-- The glossary calls an item's quantity its stock on hand (INV-2), so the refusal says it too.
do $$
begin
  execute replace(pg_get_functiondef('public.inventory_balance_not_below_zero()'::regprocedure),
    'has a balance of %s %s', 'has a stock on hand of %s %s');
end $$;
