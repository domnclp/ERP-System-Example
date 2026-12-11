-- Labor Code Art. 103 (PAY-18): at most 16 days from a cutoff's pay day to the
-- pay day of the cutoff right next to it. The cutoff just before ends the day
-- before this one starts; the cutoff just after starts the day after it ends.
-- Archived cutoffs don't count, and across a gap there's no check. The form
-- checks the same rule first (checkCutoff in src/lib/cutoffs.ts).
create function public.cutoff_pay_interval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_pay date;
  after_pay date;
begin
  if new.archived_at is not null then
    return new;
  end if;

  select c.pay_day into before_pay from public.cutoffs c
  where c.period_end = new.period_start - 1 and c.archived_at is null and c.id <> new.id;
  if before_pay is not null and new.pay_day - before_pay > 16 then
    raise exception 'The pay day can''t be more than 16 days after the last one, %. Choose % or earlier.',
      to_char(before_pay, 'FMMonth FMDD'), to_char(before_pay + 16, 'FMMonth FMDD')
      using errcode = '23514';
  end if;

  select c.pay_day into after_pay from public.cutoffs c
  where c.period_start = new.period_end + 1 and c.archived_at is null and c.id <> new.id;
  if after_pay is not null and after_pay - new.pay_day > 16 then
    raise exception 'The next cutoff is paid %, more than 16 days after this pay day. Choose a pay day from %.',
      to_char(after_pay, 'FMMonth FMDD'), to_char(after_pay - 16, 'FMMonth FMDD')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cutoffs_pay_interval
  before insert or update of period_start, period_end, pay_day, archived_at on public.cutoffs
  for each row execute function public.cutoff_pay_interval();
