-- The Dashboard's day strip for everyone (DES-10, 2026-10-31): the days of the
-- cutoff that covers today in Manila, for any signed-in admin, even without
-- Payroll. Only the schedule leaves: the period, the rest days and the
-- holidays inside it (their kind too, since a special working day is a work
-- day). No cutoff id, status, pay day or attendance, no other cutoff, and RLS
-- on cutoffs, holidays and payroll_settings stays as it is (ADR 0001).
create function public.current_cutoff_calendar()
returns table (period_start date, period_end date, rest_days smallint[], holidays jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select c.period_start,
    c.period_end,
    coalesce((select s.rest_days from public.payroll_settings s), '{0}'),
    coalesce(
      (select jsonb_agg(jsonb_build_object('date', h.holiday_date, 'name', h.name, 'kind', h.kind) order by h.holiday_date)
       from public.holidays h
       where h.archived_at is null and h.holiday_date between c.period_start and c.period_end),
      '[]'
    )
  from public.cutoffs c
  where c.archived_at is null
    and (now() at time zone 'Asia/Manila')::date between c.period_start and c.period_end
    -- A signed-in admin who has passed the authenticator code, as has_permission asks.
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (select 1 from public.admin_accounts a where a.user_id = auth.uid() and a.archived_at is null);
$$;

revoke execute on function public.current_cutoff_calendar() from public, anon;
grant execute on function public.current_cutoff_calendar() to authenticated;
