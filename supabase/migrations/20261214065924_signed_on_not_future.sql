-- PAY-6, PAY-20: a consent form can't be signed in the future, in Manila. Signed on
-- never changes once saved, so a date that passes this check always will.

alter table public.cash_advances
  add constraint cash_advances_signed_on_not_future check (signed_on <= (now() at time zone 'Asia/Manila')::date);
alter table public.adjustments
  add constraint adjustments_signed_on_not_future check (signed_on <= (now() at time zone 'Asia/Manila')::date);
