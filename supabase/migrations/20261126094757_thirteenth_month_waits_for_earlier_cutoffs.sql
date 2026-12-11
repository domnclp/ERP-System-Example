-- PAY-8: the 13th-month payment counts basic pay on approved payslips, so it
-- waits for every cutoff of the year up to December's first to be approved.
-- Otherwise a cutoff still open would be left out and underpaid by December 24.
-- Otherwise unchanged from 20261126094609_thirteenth_month_guards.sql.

create or replace function public.thirteenth_month_payment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  open_one date;
begin
  if not exists (
    select 1 from public.cutoffs c
    where c.archived_at is null
      and c.half = 'first'
      and c.pay_month = make_date(new.year, 12, 1)
      and c.status in ('approved', 'locked')
  ) then
    raise exception 'Approve December''s first cutoff of % before paying the 13th month.', new.year using errcode = '23514';
  end if;
  select min(c.period_end) into open_one
  from public.cutoffs c
  where c.archived_at is null
    and c.status in ('open', 'in_review')
    and c.pay_month between make_date(new.year, 1, 1) and make_date(new.year, 12, 1)
    and not (c.pay_month = make_date(new.year, 12, 1) and c.half = 'month_end');
  if open_one is not null then
    raise exception 'Approve the cutoff ending % first: the 13th month counts its basic pay.', to_char(open_one, 'FMMon FMDD, YYYY')
      using errcode = '23514';
  end if;
  if exists (
    select 1 from public.cutoffs c
    where c.archived_at is null and c.half = 'first' and c.pay_month = make_date(new.year + 1, 1, 1) and c.status in ('approved', 'locked')
  ) then
    raise exception 'January''s first cutoff of % is approved, so it can''t pay a 13th-month shortfall. Send it back before paying the % 13th month.', new.year + 1, new.year
      using errcode = '23514';
  end if;
  return new;
end;
$$;
