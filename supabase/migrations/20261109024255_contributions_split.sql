-- Contributions split across the month (contribution-split ticket 03).
--
-- Both of a month's cutoffs now take contributions, on the tables in force on
-- the month's first day (PAY-4), so a contribution table version is used by
-- any approved or locked cutoff of a month on or after its start. From
-- 20261109022855_cutoff_halves.sql, which still counted month-end cutoffs only.
create or replace function public.contribution_version_user(p_agency public.contribution_kind, p_start date, p_id uuid)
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
    and c.pay_month >= p_start
    and not exists (
      select 1 from public.contribution_tables t
      where t.archived_at is null and t.id <> p_id and t.agency = p_agency
        and t.effective_date > p_start and t.effective_date <= c.pay_month
    );
$$;
