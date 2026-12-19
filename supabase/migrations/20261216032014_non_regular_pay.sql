-- Contractual and project-based pay may be below the minimum wage; only a
-- regular's may not (PAY-24, owner 2026-12-16). Their pay also has no
-- contributions or tax, which the app works out (PAY-4, PAY-14).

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
  if minimum is not null and new.daily_rate < minimum
     and (select e.employment_type from public.employees e where e.id = new.employee_id) = 'regular' then
    raise exception 'A regular''s daily rate can''t be below the ₱% minimum wage.', to_char(minimum, 'FM999,999,990.00')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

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
  select string_agg(e.first_name || ' ' || e.last_name || coalesce(' ' || e.name_extension, ''), ', ' order by e.last_name, e.first_name) into below
    from public.employees e
    where e.archived_at is null and e.status <> 'separated' and e.employment_type = 'regular'
      and public.rate_on(e.id, new.period_end) < minimum;
  if below is not null then
    raise exception 'Raise these regulars to the ₱% minimum wage first: %.', to_char(minimum, 'FM999,999,990.00'), below
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Someone becomes regular only at or above the minimum: their rate today and
-- every later one, each against the minimum in force when it starts (or today).
-- shortcut: a minimum that starts during one of those rates isn't checked here;
-- the payslip blocker and the review check above catch it.
create function public.employee_regular_at_minimum()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if new.employment_type = 'regular' and old.employment_type <> 'regular' and exists (
    select 1 from public.employee_rates r
    where r.employee_id = new.id and r.archived_at is null
      and r.effective_date >= coalesce(
        (select max(x.effective_date) from public.employee_rates x
         where x.employee_id = new.id and x.archived_at is null and x.effective_date <= today),
        '-infinity')
      and r.daily_rate < public.minimum_wage_on(greatest(r.effective_date, today))
  ) then
    raise exception 'Their daily rate is below the minimum wage. Raise it before making them regular.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employees_regular_at_minimum before update of employment_type on public.employees
  for each row execute function public.employee_regular_at_minimum();
revoke execute on function public.employee_regular_at_minimum() from public, authenticated;
