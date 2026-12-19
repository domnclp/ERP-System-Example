-- A regular stops being regular only once the month is settled (PAY-4, owner
-- 2026-12-16). The month's first cutoff took their Pag-IBIG and half their SSS;
-- the month end, which settles the rest and the employer's share, works out
-- nothing for a non-regular.

create function public.employee_leaves_regular_month_settled()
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

create trigger employees_leaves_regular_month_settled before update of employment_type on public.employees
  for each row execute function public.employee_leaves_regular_month_settled();
revoke execute on function public.employee_leaves_regular_month_settled() from public, authenticated;
