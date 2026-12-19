-- Only the latest pay month with an approved first cutoff can hold a regular
-- back (PAY-4). An older month whose month end was archived or never made
-- would otherwise keep them regular for good.

create or replace function public.employee_leaves_regular_month_settled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.employment_type = 'regular' and new.employment_type <> 'regular' and exists (
    select 1 from public.payslips p
    join public.cutoffs c on c.id = p.cutoff_id
    where p.employee_id = new.id and p.archived_at is null and c.archived_at is null
      and c.half = 'first' and c.status in ('approved', 'locked')
      and c.pay_month = (
        select max(x.pay_month) from public.cutoffs x
        where x.archived_at is null and x.half = 'first' and x.status in ('approved', 'locked')
      )
      and (coalesce((p.lines ->> 'sss')::numeric, 0) > 0 or coalesce((p.lines ->> 'pagibig')::numeric, 0) > 0)
      and not exists (
        select 1 from public.cutoffs m
        where m.archived_at is null and m.pay_month = c.pay_month and m.half = 'month_end' and m.status in ('approved', 'locked')
      )
  ) then
    raise exception 'Approve this month''s second cutoff first: the first cutoff took their contributions as a regular.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.employee_leaves_regular_month_settled() from public, authenticated;
