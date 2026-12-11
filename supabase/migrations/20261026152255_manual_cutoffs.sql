-- Cutoffs are created by hand (PAY-3, 2026-10-26): nothing generates them from a
-- pay schedule any more. What's left of pay_schedule is payroll settings: rest
-- days, the work day, and the deduction switches.

alter table public.pay_schedule rename to payroll_settings;
alter table public.payroll_settings rename constraint pay_schedule_pkey to payroll_settings_pkey;
alter table public.payroll_settings rename constraint pay_schedule_work_day to payroll_settings_work_day;
alter trigger pay_schedule_touch on public.payroll_settings rename to payroll_settings_touch;

alter table public.payroll_settings
  drop column split_day,
  drop column first_pay_day,
  drop column second_pay_day;

-- "Pay day" is the glossary term.
alter table public.cutoffs rename column pay_date to pay_day;
alter table public.cutoffs
  rename constraint cutoffs_pay_date_in_or_after_period to cutoffs_pay_day_in_or_after_period;

-- Dates can only change while a cutoff is open; past that, payroll depends on them.
create or replace function public.cutoff_dates_fixed_after_open()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'open'
     and (new.period_start, new.period_end, new.pay_day) is distinct from (old.period_start, old.period_end, old.pay_day) then
    raise exception 'Only an open cutoff''s dates can change.' using errcode = '42501';
  end if;
  return new;
end;
$$;
