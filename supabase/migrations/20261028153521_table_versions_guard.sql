-- Contribution and withholding table versions stay as approved payroll used
-- them (deductions-and-totals ticket 06; adr/0006). A version an approved or
-- locked cutoff used can't change, and a new or moved version can't start on
-- or before an approved cutoff that would then use it. Contributions are only
-- worked out on month-end cutoffs; withholding tax on every cutoff.

-- The period end of the first approved or locked cutoff that uses, or would
-- use, a version starting on p_start: no other version starts after it and on
-- or before the cutoff's period end. p_id leaves the version itself out.
create function public.contribution_version_user(p_agency public.contribution_kind, p_start date, p_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select min(c.period_end)
  from public.cutoffs c
  where c.archived_at is null
    and c.status in ('approved', 'locked')
    and c.period_end >= p_start
    and c.period_end = (date_trunc('month', c.period_end) + interval '1 month - 1 day')::date
    and not exists (
      select 1 from public.contribution_tables t
      where t.archived_at is null and t.id <> p_id and t.agency = p_agency
        and t.effective_date > p_start and t.effective_date <= c.period_end
    );
$$;

create function public.withholding_version_user(p_start date, p_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select min(c.period_end)
  from public.cutoffs c
  where c.archived_at is null
    and c.status in ('approved', 'locked')
    and c.period_end >= p_start
    and not exists (
      select 1 from public.withholding_tables t
      where t.archived_at is null and t.id <> p_id
        and t.effective_date > p_start and t.effective_date <= c.period_end
    );
$$;

create function public.table_version_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  used date;
  user_of_new date;
begin
  if tg_table_name = 'contribution_tables' then
    if tg_op = 'UPDATE' then
      used := public.contribution_version_user(old.agency, old.effective_date, old.id);
    end if;
    if new.archived_at is null then
      user_of_new := public.contribution_version_user(new.agency, new.effective_date, new.id);
    end if;
  else
    if tg_op = 'UPDATE' then
      used := public.withholding_version_user(old.effective_date, old.id);
    end if;
    if new.archived_at is null then
      user_of_new := public.withholding_version_user(new.effective_date, new.id);
    end if;
  end if;

  if used is not null then
    raise exception 'The approved cutoff ending %, % used this table, so it can''t change. Add a new version instead.',
      public.month_day(used), extract(year from used) using errcode = '23514';
  end if;
  if user_of_new is not null then
    raise exception 'The approved cutoff ending %, % would use this version. Start it after that date.',
      public.month_day(user_of_new), extract(year from user_of_new) using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger contribution_tables_rules before insert or update on public.contribution_tables
  for each row execute function public.table_version_rules();
create trigger withholding_tables_rules before insert or update on public.withholding_tables
  for each row execute function public.table_version_rules();
