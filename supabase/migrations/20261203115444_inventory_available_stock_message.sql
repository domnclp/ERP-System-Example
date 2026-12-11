-- The refusal names an item's quantity as its available stock (INV-2), not its stock on hand.
do $$
begin
  execute replace(pg_get_functiondef('public.inventory_balance_not_below_zero()'::regprocedure),
    'has a stock on hand of %s %s', 'has an available stock of %s %s');
end $$;
