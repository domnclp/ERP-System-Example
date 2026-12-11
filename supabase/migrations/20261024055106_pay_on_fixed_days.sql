-- Pay days are fixed days of the month, not a delay after the cutoff (Super
-- Admin, 2026-10-24): cutoff 1 (1st-15th) is paid on the 15th, cutoff 2 (16th to
-- month end) on the 30th, or the month's last day when it's shorter. A pay day on
-- a rest day or holiday moves to the working day before; that's worked out in
-- the app (src/lib/cutoffs.ts) because it needs the holiday calendar.

alter table public.pay_schedule
  drop column pay_delay_days,
  add column first_pay_day smallint not null default 15 check (first_pay_day between 1 and 31),
  add column second_pay_day smallint not null default 30 check (second_pay_day between 1 and 31);

-- Cutoff 2 is paid on the 30th, before its last day (the 31st), so the pay date
-- only has to fall on or after the cutoff starts.
alter table public.cutoffs
  drop constraint cutoffs_check1,
  add constraint cutoffs_pay_date_in_or_after_period check (pay_date >= period_start);
