-- One active government loan of each kind per employee in any month (PAY-4).
-- The agencies allow one at a time, and a renewal archives the old loan first,
-- so a second active loan of the same kind in the same months is a double
-- entry that would take the payment twice. Adding or restoring one is refused.
-- Security definer so the check sees every loan, whatever the caller can read.
-- shortcut: two inserts at the very same moment could both pass; fine for one Super Admin, upgrade to an exclusion constraint if several people enter loans at once.

create or replace function public.government_loans_rules()
returns trigger
language plpgsql
security definer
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
  if new.archived_at is null and exists (
    select 1 from public.government_loans l
    where l.employee_id = new.employee_id and l.kind = new.kind and l.id <> new.id and l.archived_at is null
      and l.first_month <= new.last_month and new.first_month <= l.last_month
  ) then
    raise exception 'This employee already has an active % in those months. Archive it first.',
      case new.kind
        when 'sss_salary' then 'SSS salary loan'
        when 'sss_calamity' then 'SSS calamity loan'
        when 'pagibig_multi_purpose' then 'Pag-IBIG multi-purpose loan'
        else 'Pag-IBIG calamity loan'
      end
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.government_loans_rules() from public, anon, authenticated;
