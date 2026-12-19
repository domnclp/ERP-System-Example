-- PAY-26: retirement pay under RA 7641, added from the calculator on a Retired
-- employee's final pay. It's pay added only and never taxed (NIRC Sec. 32(B)(6)).
alter table public.adjustments
  drop constraint adjustments_kind_check,
  add constraint adjustments_kind_check check (kind in ('other', 'other_benefit', 'basic_correction', 'thirteenth_month_shortfall', 'retirement_pay')),
  add constraint adjustments_retirement_pay_paid check (kind <> 'retirement_pay' or (amount > 0 and not taxable));
