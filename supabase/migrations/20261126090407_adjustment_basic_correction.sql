-- PAY-8, PD 851: a basic correction is unpaid days worked (added) or overpaid
-- days taken back (deducted). It counts in basic pay, so the 13th month counts
-- it. Its sign says which, so either is allowed.

alter table public.adjustments
  drop constraint adjustments_kind_check,
  add constraint adjustments_kind_check check (kind in ('other', 'other_benefit', 'basic_correction'));
