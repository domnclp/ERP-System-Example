-- A new, moved or restored minimum wage can't land on a cutoff in review
-- (PAY-24, security week ticket 09). Approval works its payslips out again,
-- so it would change them after review checked them. Approved and locked
-- cutoffs keep their saved payslips, so a late wage order may still start
-- before them.

create or replace function public.minimum_wage_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  used date;
  in_review date;
begin
  if tg_op = 'UPDATE' and old.archived_at is null then
    used := public.minimum_wage_user(old.effective_date, old.id);
  end if;
  if used is not null then
    raise exception 'The cutoff ending %, % used this minimum wage, so it can''t change. Add a new one from a later date instead.',
      public.month_day(used), extract(year from used) using errcode = '23514';
  end if;

  if new.archived_at is null then
    select min(c.period_end) into in_review
      from public.cutoffs c
      where c.archived_at is null and c.status = 'in_review'
        and c.period_end >= new.effective_date
        and not exists (
          select 1 from public.minimum_wages m
          where m.archived_at is null and m.id <> new.id
            and m.effective_date > new.effective_date and m.effective_date <= c.period_start
        );
  end if;
  if in_review is not null then
    raise exception 'The cutoff ending %, % is in review and would use this minimum wage. Send it back to Open first.',
      public.month_day(in_review), extract(year from in_review) using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.minimum_wage_rules() from public, anon, authenticated;

drop trigger minimum_wages_rules on public.minimum_wages;
create trigger minimum_wages_rules before insert or update on public.minimum_wages
  for each row execute function public.minimum_wage_rules();
