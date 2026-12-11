-- Labor Code Art. 103 (PAY-3, PAY-18): a cutoff covers at most 16 days,
-- counting both ends, and is paid on or after its last day, at most 16 days
-- later. Added not valid so an older row can't stop the push; new and
-- changed rows are checked.
alter table public.cutoffs
  drop constraint cutoffs_at_most_31_days,
  drop constraint cutoffs_pay_day_after_end,
  add constraint cutoffs_at_most_16_days check (period_end - period_start < 16) not valid,
  add constraint cutoffs_pay_day_within_16_days check (pay_day >= period_end and pay_day - period_end <= 16) not valid;
