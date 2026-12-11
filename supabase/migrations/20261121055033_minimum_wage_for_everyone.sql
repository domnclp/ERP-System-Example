-- The minimum wage covers every employee, whatever their employment type
-- (PAY-24, Super Admin, 2026-11-21; Wage Order IVA-23 Sec. 4).

create or replace function public.employee_rate_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  minimum numeric;
begin
  if new.archived_at is not null then
    return new;
  end if;
  -- Admins only: the seed and scripts load history that predates the rule.
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated'
     and new.effective_date <= (select max(c.period_end) from public.cutoffs c where c.archived_at is null)
     and not exists (
       select 1 from public.cutoffs c
       where c.archived_at is null and c.status = 'open' and c.period_start = new.effective_date
     ) then
    raise exception 'A new rate starts on the first day of an open cutoff, or after the last cutoff ends.' using errcode = '23514';
  end if;
  minimum := public.minimum_wage_on(new.effective_date);
  if minimum is not null and new.daily_rate < minimum then
    raise exception 'A daily rate can''t be below the ₱% minimum wage.', to_char(minimum, 'FM999,999,990.00')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- The type no longer changes pay, so changing it is never refused.
drop trigger employees_regular_at_minimum on public.employees;
drop function public.employee_regular_at_minimum();

create or replace function public.cutoff_review_minimum_wage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  minimum numeric;
  below text;
begin
  if not (old.status = 'open' and new.status = 'in_review') then
    return new;
  end if;
  minimum := public.minimum_wage_on(new.period_end);
  if minimum is null then
    return new;
  end if;
  select string_agg(e.first_name || ' ' || e.last_name, ', ' order by e.last_name, e.first_name) into below
    from public.employees e
    where e.archived_at is null and e.status <> 'resigned'
      and public.rate_on(e.id, new.period_end) < minimum;
  if below is not null then
    raise exception 'Raise these employees to the ₱% minimum wage first: %.', to_char(minimum, 'FM999,999,990.00'), below
      using errcode = '23514';
  end if;
  return new;
end;
$$;
