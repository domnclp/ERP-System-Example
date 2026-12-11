-- Previous employer pay (PAY-23): the lock also covers the row being changed,
-- so a locked row can't be moved to another employee or year to get round it.

create or replace function public.previous_employer_pay_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  used date;
begin
  select min(c.period_end) into used
  from public.payslips p
  join public.cutoffs c on c.id = p.cutoff_id
  where p.archived_at is null
    and c.archived_at is null
    and c.status in ('approved', 'locked')
    and jsonb_typeof(p.lines -> 'yearEnd') = 'object'
    and (
      (p.employee_id = new.employee_id and extract(year from c.pay_month) = new.year)
      or (tg_op = 'UPDATE' and p.employee_id = old.employee_id and extract(year from c.pay_month) = old.year)
    );
  if used is not null then
    raise exception 'The approved cutoff ending %, % squared this year''s tax with these figures, so they can''t change.',
      public.month_day(used), extract(year from used) using errcode = '23514';
  end if;
  return new;
end;
$$;
