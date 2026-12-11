-- A cutoff inserted without a month or mark gets what the form would fill in
-- (contribution-split ticket 02, lib/cutoffs.ts suggestedHalf): the period
-- end's month, and first when the period starts by the 15th. The form always
-- sends both; this keeps scripts and tests that only know the dates working.
create function public.cutoff_marks_from_dates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.pay_month := coalesce(new.pay_month, date_trunc('month', new.period_end)::date);
  new.half := coalesce(new.half, case when extract(day from new.period_start) <= 15
    then 'first'::public.cutoff_half else 'month_end'::public.cutoff_half end);
  return new;
end;
$$;

-- Named to run before cutoffs_halves_in_order, which needs the mark.
create trigger cutoffs_a_marks_from_dates before insert on public.cutoffs
  for each row execute function public.cutoff_marks_from_dates();
