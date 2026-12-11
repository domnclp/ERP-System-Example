-- An adjustment's kind (PAY-23). An other benefit (a bonus, productivity
-- incentive, loyalty award or gift) is pay added only, and is never taxed on
-- its cutoff: the year-end tax adjustment taxes the part of the year's 13th
-- month and other benefits over ₱90,000.

alter table public.adjustments
  add column kind text not null default 'other'
    constraint adjustments_kind_check check (kind in ('other', 'other_benefit')),
  add constraint adjustments_other_benefit_paid check (kind <> 'other_benefit' or (amount > 0 and not taxable));
