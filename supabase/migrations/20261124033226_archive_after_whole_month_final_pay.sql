-- A leaver whose final pay is on a month's first cutoff isn't on that month's
-- second cutoff: the final payslip already worked out the whole month (PAY-26,
-- final-pay ticket 04, decision 21). So archiving them doesn't wait for it.
create or replace function public.employee_archive_keeps_pay()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  waiting_month date;
begin
  if old.archived_at is not null or new.archived_at is null then
    return new;
  end if;
  if exists (
    select 1 from public.attendance_days a
    join public.cutoffs c on a.work_date between c.period_start and c.period_end
    where a.employee_id = new.id and a.archived_at is null
      and c.archived_at is null and c.status in ('open', 'in_review')
  ) or exists (
    select 1 from public.cash_advances b join public.cutoffs c on c.id = b.cutoff_id
    where b.employee_id = new.id and b.archived_at is null and c.status in ('open', 'in_review')
  ) or exists (
    select 1 from public.adjustments j join public.cutoffs c on c.id = j.cutoff_id
    where j.employee_id = new.id and j.archived_at is null and c.status in ('open', 'in_review')
  ) then
    raise exception 'They have pay in a cutoff that isn''t approved yet. Mark them Separated instead, and archive them once that cutoff is approved.'
      using errcode = '23514';
  end if;
  -- Paid on a first cutoff (gross above ₱0, as the payroll builder counts it)
  -- whose month has no approved or locked second cutoff.
  select f.pay_month into waiting_month
    from public.payslips p join public.cutoffs f on f.id = p.cutoff_id
    where p.employee_id = new.id and p.archived_at is null and p.gross > 0
      and f.archived_at is null and f.half = 'first'
      -- Final pay there already worked out the whole month (PAY-26, decision 21).
      and p.lines ->> 'contributionHalf' is distinct from 'month_end'
      and not exists (
        select 1 from public.cutoffs m
        where m.pay_month = f.pay_month and m.half = 'month_end'
          and m.archived_at is null and m.status in ('approved', 'locked'))
    order by f.pay_month limit 1;
  if waiting_month is not null then
    raise exception '% is on %''s second cutoff. Archive them after it''s approved.',
      new.first_name, to_char(waiting_month, 'FMMonth')
      using errcode = '23514';
  end if;
  return new;
end;
$$;
