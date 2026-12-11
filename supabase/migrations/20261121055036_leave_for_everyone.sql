-- Annual and sick leave for every employee, from hire with the hire-month
-- table, whatever their employment type (PAY-9, Super Admin, 2026-11-21).

create or replace function public.leave_balances_for_year(p_year int)
returns table (employee_id uuid, kind public.leave_kind, allowed numeric, source text, note text, used integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id,
    k.kind,
    coalesce(le.days, case
      when e.hire_date is not null and extract(year from e.hire_date) > p_year then 0
      when e.hire_date is not null and extract(year from e.hire_date) = p_year
        then least(s.leave_by_hire_month[extract(month from e.hire_date)::int], k.yearly)
      else k.yearly
    end)::numeric,
    case
      when le.id is not null then 'set'
      when e.hire_date is not null and extract(year from e.hire_date) >= p_year then 'hire_month'
      else 'yearly'
    end,
    le.note,
    coalesce(u.days, 0)::integer
  from public.employees e
  cross join public.payroll_settings s
  cross join lateral (values
    ('annual'::public.leave_kind, 'leave', s.leave_annual_days),
    ('sick'::public.leave_kind, 'sick_leave', s.leave_sick_days)
  ) as k(kind, status, yearly)
  left join public.leave_entitlements le
    on le.employee_id = e.id and le.year = p_year and le.kind = k.kind and le.archived_at is null
  left join lateral (
    select count(*) as days from public.attendance_days a
    where a.employee_id = e.id and a.archived_at is null and a.status::text = k.status
      and a.work_date between make_date(p_year, 1, 1) and make_date(p_year, 12, 31)
  ) u on true;
$$;

-- As in 20261109071923, without the regulars-only refusal.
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
