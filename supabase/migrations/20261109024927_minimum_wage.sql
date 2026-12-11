-- Minimum wage and rate rules (contribution-split ticket 04).
--
-- The minimum wage changes by wage order, each version from its own date. A
-- regular's daily rate can't be below the minimum in force when it starts, and
-- nobody becomes regular below it. A new rate starts on the first day of an
-- open cutoff, or after the last cutoff ends, never in the middle of one (PAY-2).
-- A cutoff with a regular below the minimum can't go for review.

create table public.minimum_wages (
  id uuid primary key default gen_random_uuid(),
  daily_rate numeric(10, 2) not null check (daily_rate > 0),
  effective_date date not null,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index minimum_wages_one_per_date on public.minimum_wages (effective_date) where archived_at is null;

create trigger minimum_wages_touch before update on public.minimum_wages
  for each row execute function public.touch_updated_at();

alter table public.minimum_wages enable row level security;
revoke all on public.minimum_wages from anon;
revoke delete on public.minimum_wages from authenticated;

create policy "view with payroll.view" on public.minimum_wages for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "add with payroll.edit" on public.minimum_wages for insert to authenticated
  with check ((select public.has_permission('payroll', 'edit')) and created_by = auth.uid());
create policy "change with payroll.edit" on public.minimum_wages for update to authenticated
  using ((select public.has_permission('payroll', 'edit')));

-- The minimum wage in force on a date, or null before the first version.
create function public.minimum_wage_on(p_date date)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select m.daily_rate from public.minimum_wages m
  where m.archived_at is null and m.effective_date <= p_date
  order by m.effective_date desc
  limit 1;
$$;

-- An employee's daily rate in force on a date.
create function public.rate_on(p_employee uuid, p_date date)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select r.daily_rate from public.employee_rates r
  where r.employee_id = p_employee and r.archived_at is null and r.effective_date <= p_date
  order by r.effective_date desc
  limit 1;
$$;

create function public.employee_rate_rules()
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
  if minimum is not null and new.daily_rate < minimum
     and (select e.employment_type from public.employees e where e.id = new.employee_id) = 'regular' then
    raise exception 'A regular''s daily rate can''t be below the ₱% minimum wage.', to_char(minimum, 'FM999,999,990.00')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employee_rates_rules before insert on public.employee_rates
  for each row execute function public.employee_rate_rules();

create function public.employee_regular_at_minimum()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  minimum numeric := public.minimum_wage_on(today);
begin
  if new.employment_type = 'regular' and old.employment_type <> 'regular'
     and minimum is not null and public.rate_on(new.id, today) < minimum then
    raise exception 'Their daily rate is below the ₱% minimum wage. Raise it before making them regular.', to_char(minimum, 'FM999,999,990.00')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employees_regular_at_minimum before update on public.employees
  for each row execute function public.employee_regular_at_minimum();

-- Like a pay day off (PAY-18): a regular below the minimum on the period end
-- holds the cutoff back from review.
create function public.cutoff_review_minimum_wage()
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
    where e.archived_at is null and e.status <> 'resigned' and e.employment_type = 'regular'
      and public.rate_on(e.id, new.period_end) < minimum;
  if below is not null then
    raise exception 'Raise these regulars to the ₱% minimum wage first: %.', to_char(minimum, 'FM999,999,990.00'), below
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cutoffs_review_minimum_wage before update on public.cutoffs
  for each row execute function public.cutoff_review_minimum_wage();
