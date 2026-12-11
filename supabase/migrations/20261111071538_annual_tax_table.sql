-- The annual BIR tax table (PAY-23, ticket 01). The year-end tax adjustment
-- takes the tax due on the year's taxable pay from it. It's a second kind of
-- withholding table, so it shares that table's access rules, versions and lock.

create type public.withholding_kind as enum ('semi_monthly', 'annual');
alter table public.withholding_tables add column kind public.withholding_kind not null default 'semi_monthly';

drop index public.withholding_tables_one_per_date;
create unique index withholding_tables_one_per_date
  on public.withholding_tables (kind, effective_date) where archived_at is null;

-- A version is used by the approved cutoffs it covers, among versions of its own kind.
-- shortcut: an annual version locks once any approved cutoff falls in its range,
-- though only year-end payslips read it; narrow it if that ever blocks a fix.
drop function public.withholding_version_user(date, uuid);
create function public.withholding_version_user(p_kind public.withholding_kind, p_start date, p_id uuid)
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
      where t.archived_at is null and t.id <> p_id and t.kind = p_kind
        and t.effective_date > p_start and t.effective_date <= c.period_end
    );
$$;

create or replace function public.table_version_rules()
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
      used := public.withholding_version_user(old.kind, old.effective_date, old.id);
    end if;
    if new.archived_at is null then
      user_of_new := public.withholding_version_user(new.kind, new.effective_date, new.id);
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

-- TRAIN's annual table from 2023 (RR 8-2018, RA 10963). Check it against the
-- official table before go-live, with the semi-monthly one. Approved cutoffs
-- may already exist; the first annual version is what they'd have used.
alter table public.withholding_tables disable trigger withholding_tables_rules;
insert into public.withholding_tables (kind, effective_date, rows, created_by) values
  ('annual', '2023-01-01', '[
    {"from": 0, "fixed": 0, "percent": 0},
    {"from": 250000, "fixed": 0, "percent": 15},
    {"from": 400000, "fixed": 22500, "percent": 20},
    {"from": 800000, "fixed": 102500, "percent": 25},
    {"from": 2000000, "fixed": 402500, "percent": 30},
    {"from": 8000000, "fixed": 2202500, "percent": 35}
  ]', null);
alter table public.withholding_tables enable trigger withholding_tables_rules;
