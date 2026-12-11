-- PAY-8: what the 13th-month payment and its January shortfall were worked out
-- from stays fixed (adr/0006).
-- 1. December's first cutoff can't go back once the year's 13th month is paid:
--    the payment counted its payslips.
-- 2. December's second cutoff can't go back once the next January's first
--    cutoff is approved or locked and the year's 13th month is paid: that
--    cutoff paid the shortfall from its payslips.
-- 3. The 13th month can't be paid once the next January's first cutoff is
--    approved or locked: its shortfall would never be paid.

create function public.cutoff_keeps_thirteenth_month()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  y int := extract(year from new.pay_month);
begin
  if not (old.status = 'approved' and new.status in ('open', 'in_review') and extract(month from new.pay_month) = 12)
     or not exists (select 1 from public.thirteenth_month_payments t where t.year = y) then
    return new;
  end if;
  if new.half = 'first' then
    raise exception 'The 13th month for % is paid from this cutoff''s payslips, so it can''t go back. Correct it with an adjustment on a later cutoff.', y
      using errcode = '23514';
  end if;
  if exists (
    select 1 from public.cutoffs c
    where c.archived_at is null and c.half = 'first' and c.pay_month = make_date(y + 1, 1, 1) and c.status in ('approved', 'locked')
  ) then
    raise exception 'January''s first cutoff of % paid the 13th-month shortfall from this cutoff''s payslips, so it can''t go back. Correct it with an adjustment on a later cutoff.', y + 1
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cutoffs_keep_thirteenth_month before update of status on public.cutoffs
  for each row execute function public.cutoff_keeps_thirteenth_month();

create or replace function public.thirteenth_month_payment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
