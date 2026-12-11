-- An employee may have two active government loans of one kind at once
-- (PAY-4, contributions-and-loans spec story 34; Super Admin 2026-11-27), so
-- the one-per-kind check from 20261127021816 goes. The guard keeps its other
-- rules and runs as the caller again, as it did before that check.

create or replace function public.government_loans_rules()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (new.employee_id, new.kind, new.monthly_amount, new.first_month, new.last_month)
      is distinct from (old.employee_id, old.kind, old.monthly_amount, old.first_month, old.last_month) then
    raise exception 'A government loan can''t change. Archive it and add a new one from the month it changes.' using errcode = '23514';
  end if;
  if new.monthly_amount <= 0 then
    raise exception 'The monthly amount must be more than ₱0.' using errcode = '23514';
  end if;
  if new.last_month < new.first_month then
    raise exception 'The last month can''t be before the first month. Change one of them.' using errcode = '23514';
  end if;
  return new;
end;
$$;
