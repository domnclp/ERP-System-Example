-- PAY-9: annual leave is renamed service incentive leave. Words only: the
-- 'leave' status and the 'annual' kind stay. As in 20261121055036 and
-- 20261109065415, with the new name in the refusals.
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
  name := case k when 'annual' then 'service incentive leave' else 'sick leave' end;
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

create or replace function public.leave_entitlement_covers_used()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
begin
  if new.archived_at is not null then
    return new;
  end if;
  select lb.used into used from public.leave_balances(new.employee_id, new.year) lb where lb.kind = new.kind;
  if new.days < used then
    raise exception '% days of % were already used in %. Set at least that many.',
      used, case new.kind when 'annual' then 'service incentive leave' else 'sick leave' end, new.year
      using errcode = '23514';
  end if;
  return new;
end;
$$;
