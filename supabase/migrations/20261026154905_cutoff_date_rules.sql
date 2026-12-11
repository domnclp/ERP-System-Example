-- The rules a cutoff's dates follow, now that cutoffs are created by hand
-- (PAY-3, PAY-18). The form checks the same rules first (src/lib/cutoffs.ts);
-- these hold for any other way in.

-- A cutoff covers at most 31 days, and is paid on or after its last day, at
-- most 31 days later.
alter table public.cutoffs
  drop constraint cutoffs_pay_day_in_or_after_period,
  add constraint cutoffs_at_most_31_days check (period_end - period_start < 31),
  add constraint cutoffs_pay_day_after_end check (pay_day >= period_end and pay_day - period_end <= 31);

-- The pay day is a working day: not a rest day, and not a holiday unless it's
-- a special working day. A holiday or rest day added later may still land on a
-- saved pay day (PAY-18); this only checks dates as they're entered.
create function public.cutoff_pay_day_is_working_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  holiday_name text;
begin
  if tg_op = 'UPDATE' and new.pay_day = old.pay_day then
    return new;
  end if;

  select h.name into holiday_name
  from public.holidays h
  where h.holiday_date = new.pay_day and h.archived_at is null and h.kind <> 'special_working';
  if holiday_name is not null then
    raise exception '% is %. Choose a working day.', to_char(new.pay_day, 'FMDD Mon'), holiday_name
      using errcode = '23514';
  end if;

  if not exists (select 1 from public.holidays h where h.holiday_date = new.pay_day and h.archived_at is null)
     and extract(dow from new.pay_day)::smallint = any (coalesce((select s.rest_days from public.payroll_settings s), '{}')) then
    raise exception '% is a % rest day. Choose a working day.', to_char(new.pay_day, 'FMDD Mon'), to_char(new.pay_day, 'FMDay')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cutoffs_pay_day_working
  before insert or update of pay_day on public.cutoffs
  for each row execute function public.cutoff_pay_day_is_working_day();
