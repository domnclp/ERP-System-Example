-- Leave is only for working days (PAY-9, Super Admin, 2026-11-09): annual or
-- sick leave on a rest day, a regular holiday or a special non-working day
-- would pay a day nobody was expected to work. A special working day is a
-- working day, so leave is allowed then.
create or replace function public.attendance_leave_within_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.leave_kind;
  b record;
  name text;
  left_days numeric;
  yr int := extract(year from new.work_date)::int;
  day_off text;
begin
  if new.archived_at is not null or new.status::text not in ('leave', 'sick_leave') then
    return new;
  end if;
  k := case new.status::text when 'leave' then 'annual' else 'sick' end;
  name := case k when 'annual' then 'annual leave' else 'sick leave' end;
  if (select employment_type from public.employees where id = new.employee_id) <> 'regular' then
    raise exception 'Only regular employees get %.', name using errcode = '23514';
  end if;
  -- A holiday off work wins over the rest day for the wording.
  select coalesce(
    (select h.name from public.holidays h
      where h.holiday_date = new.work_date and h.archived_at is null and h.kind in ('regular', 'special_non_working')),
    (select 'a rest day' from public.payroll_settings s where extract(dow from new.work_date)::int = any (s.rest_days))
  ) into day_off;
  if day_off is not null then
    raise exception '% is %, not a working day. Leave is only for working days.',
      to_char(new.work_date, 'FMMon FMDD'), day_off using errcode = '23514';
  end if;
  select * into b from public.leave_balances(new.employee_id, yr) lb where lb.kind = k;
  -- This day counts once, whether it's new or changed from another status.
  if b.used - (case when tg_op = 'UPDATE' and old.status = new.status and old.archived_at is null then 1 else 0 end) + 1 > b.allowed then
    left_days := greatest(b.allowed - b.used, 0);
    if left_days = 0 then
      raise exception 'No % is left for %.', name, yr using errcode = '23514';
    end if;
    raise exception 'Only % % of % % left for %.', left_days, case when left_days = 1 then 'day' else 'days' end, name,
      case when left_days = 1 then 'is' else 'are' end, yr using errcode = '23514';
  end if;
  return new;
end;
$$;
