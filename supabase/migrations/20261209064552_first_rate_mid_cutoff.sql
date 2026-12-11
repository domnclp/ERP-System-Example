-- PAY-2: an employee's first rate may start on any day of an open cutoff, so a
-- new hire's rate can start on their hire date. Later rates still start on an
-- open cutoff's first day or after the last cutoff.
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
     )
     and not (
       not exists (select 1 from public.employee_rates r where r.employee_id = new.employee_id and r.archived_at is null)
       and exists (
         select 1 from public.cutoffs c
         where c.archived_at is null and c.status = 'open' and new.effective_date between c.period_start and c.period_end
       )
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
