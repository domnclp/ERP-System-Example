-- Two gaps in the maternity leave allocation (PAY-27, RA 11210 Sec. 6):
-- 1. The mother isn't given her own days: a delivery her maternity leave period
--    covers gives her no allocation.
-- 2. A mother gives 7 days in all: when the same delivery date is recorded on
--    more than one employee, their allocation days for it share the 7.
-- statutory_leave_check is as before apart from the allocation; the picker
-- (statutory_leave_open) leaves out the allocation for a delivery her period covers.
create or replace function public.statutory_leave_check(p_employee uuid, p_date date, p_status public.attendance_status, p_except uuid)
returns table (days_left integer, reason text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pd public.employee_personal_details;
  dl record;
  day_off text;
  used integer;
  hired date;
  extra integer;
  first_day date;
  prev date;
  own integer;
begin
  if p_status not in ('paternity_leave', 'solo_parent_leave', 'vawc_leave', 'special_leave_women', 'maternity_leave_allocation') then
    return;
  end if;
  -- As in attendance_leave_within_balance: a holiday off work wins over the rest day.
  select coalesce(
    (select h.name from public.holidays h
      where h.holiday_date = p_date and h.archived_at is null and h.kind in ('regular', 'special_non_working')),
    (select 'a rest day' from public.payroll_settings s where extract(dow from p_date)::int = any (s.rest_days))
  ) into day_off;
  if day_off is not null then
    return query select 0, format('%s is %s, not a working day. Leave is only for working days.', to_char(p_date, 'FMMon FMDD'), day_off);
    return;
  end if;

  select * into pd from public.employee_personal_details where employee_id = p_employee;

  if p_status = 'special_leave_women' then
    if pd.sex is distinct from 'female' then
      return query select 0, 'Special leave for women is for a woman. Set the sex to Female on the employee page.';
      return;
    end if;
    select e.hire_date into hired from public.employees e where e.id = p_employee;
    if hired is null then
      return query select 0, 'Special leave for women needs 6 months since the hire date. Enter the hire date on the employee page.';
      return;
    end if;
    if p_date < hired + interval '6 months' then
      return query select 0, format('Special leave for women needs 6 months since the hire date. It opens on %s.', to_char(hired + interval '6 months', 'FMMon FMDD, YYYY'));
      return;
    end if;
    -- The first day is where the unbroken run of this leave starts: walk back
    -- over earlier days of it while only rest days, holidays off work and other
    -- leave lie between. A working day with anything else, or nothing, breaks it.
    -- shortcut: a day entered before the run's saved days doesn't recheck them; check every day if leave gets entered out of order.
    first_day := p_date;
    loop
      exit when p_date >= first_day + interval '2 months';
      select max(a.work_date) into prev from public.attendance_days a
      where a.employee_id = p_employee and a.archived_at is null and a.status = 'special_leave_women'
        and a.work_date < first_day and a.id is distinct from p_except;
      exit when prev is null;
      exit when exists (
        select 1 from generate_series(prev + 1, first_day - 1, interval '1 day') g(day)
        where not exists (select 1 from public.holidays h
            where h.holiday_date = g.day::date and h.archived_at is null and h.kind in ('regular', 'special_non_working'))
          and not exists (select 1 from public.payroll_settings s where extract(dow from g.day)::int = any (s.rest_days))
          and not exists (select 1 from public.attendance_days a
            where a.employee_id = p_employee and a.archived_at is null and a.work_date = g.day::date
              and a.status in ('leave', 'sick_leave', 'paternity_leave', 'solo_parent_leave', 'vawc_leave', 'maternity_leave_allocation', 'maternity_leave'))
      );
      first_day := prev;
    end loop;
    -- No day 2 months or more after the first day (RA 9710 Sec. 18).
    if p_date >= first_day + interval '2 months' then
      return query select 0, format('Special leave for women lasts 2 months from its first day, %s. Its last day was %s.',
        to_char(first_day, 'FMMon FMDD, YYYY'), to_char(first_day + interval '2 months' - interval '1 day', 'FMMon FMDD, YYYY'));
      return;
    end if;
    -- Days left: the working days from this one to the last day.
    return query select count(*)::integer, null::text
    from generate_series(p_date, first_day + interval '2 months' - interval '1 day', interval '1 day') g(day)
    where not exists (select 1 from public.holidays h
        where h.holiday_date = g.day::date and h.archived_at is null and h.kind in ('regular', 'special_non_working'))
      and not exists (select 1 from public.payroll_settings s where extract(dow from g.day)::int = any (s.rest_days));
    return;
  end if;

  if p_status = 'vawc_leave' then
    if pd.sex is distinct from 'female' then
      return query select 0, 'Confidential leave is for a woman. Set the sex to Female on the employee page.';
      return;
    end if;
    select coalesce(sum(x.extra_days), 0) into extra from public.confidential_leave_extensions x
    where x.employee_id = p_employee and x.archived_at is null and x.year = extract(year from p_date)::int;
    select count(*) into used from public.attendance_days a
    where a.employee_id = p_employee and a.archived_at is null and a.status = 'vawc_leave'
      and date_trunc('year', a.work_date) = date_trunc('year', p_date)
      and a.id is distinct from p_except;
    return query select greatest(10 + extra - used, 0), null::text;
    return;
  end if;

  if p_status = 'solo_parent_leave' then
    if not coalesce(pd.solo_parent, false) then
      return query select 0, 'Solo parent leave is for a solo parent. Mark them as a solo parent on the employee page.';
      return;
    end if;
    select e.hire_date into hired from public.employees e where e.id = p_employee;
    if hired is null then
      return query select 0, 'Solo parent leave needs 6 months since the hire date. Enter the hire date on the employee page.';
      return;
    end if;
    if p_date < hired + interval '6 months' then
      return query select 0, format('Solo parent leave needs 6 months since the hire date. It opens on %s.', to_char(hired + interval '6 months', 'FMMon FMDD, YYYY'));
      return;
    end if;
    select count(*) into used from public.attendance_days a
    where a.employee_id = p_employee and a.archived_at is null and a.status = 'solo_parent_leave'
      and date_trunc('year', a.work_date) = date_trunc('year', p_date)
      and a.id is distinct from p_except;
    return query select greatest(7 - used, 0), null::text;
    return;
  end if;

  -- Paternity leave and the maternity leave allocation count from a delivery.
  -- The allocation is for anyone the mother names, so it checks no sex or civil status.
  if p_status = 'paternity_leave' then
    if pd.sex is distinct from 'male' then
      return query select 0, 'Paternity leave is for a married man. Set the sex to Male on the employee page.';
      return;
    end if;
    if pd.civil_status is distinct from 'married' then
      return query select 0, 'Paternity leave is for a married man. Set his civil status to Married on the employee page.';
      return;
    end if;
  end if;

  -- The day belongs to the latest delivery on or before it.
  -- shortcut: days for an earlier delivery can't be taken after a later one; split by a chosen delivery if that ever happens.
  select x.delivered_on, x.n, x.next_on into dl from (
    select d.delivered_on, row_number() over w as n, lead(d.delivered_on) over w as next_on
    from public.deliveries d
    where d.employee_id = p_employee and d.archived_at is null
    window w as (order by d.delivered_on, d.created_at, d.id)
  ) x
  where x.delivered_on <= p_date
  order by x.n desc
  limit 1;
  if not found then
    return query select 0, format('%s starts on or after a delivery. Record the delivery on the employee page.',
      case p_status when 'paternity_leave' then 'Paternity leave' else 'Maternity leave allocation' end);
    return;
  end if;
  if p_status = 'paternity_leave' and dl.n > 4 then
    return query select 0, format('Paternity leave covers the first 4 deliveries only. The %s delivery is number %s.', to_char(dl.delivered_on, 'FMMon FMDD, YYYY'), dl.n);
    return;
  end if;

  if p_status = 'maternity_leave_allocation' then
    -- The mother can't be given her own days: her maternity leave already counts them.
    if exists (
      select 1 from public.maternity_leave_periods m
      where m.employee_id = p_employee and m.archived_at is null
        and dl.delivered_on between m.starts_on and m.starts_on + m.days - 1
    ) then
      return query select 0, format('Maternity leave allocation is for the father or a caregiver. Her maternity leave covers the %s delivery.',
        to_char(dl.delivered_on, 'FMMon FMDD, YYYY'));
      return;
    end if;
    -- A mother gives 7 days in all, so count the days of everyone with this delivery date.
    -- shortcut: two unrelated births on the same day share the 7 days; link each delivery to its mother if that ever happens.
    select count(*) filter (where a.employee_id = p_employee), count(*) into own, used
    from public.attendance_days a
    where a.archived_at is null and a.status = p_status and a.id is distinct from p_except
      and a.work_date >= dl.delivered_on
      and exists (select 1 from public.deliveries d
        where d.employee_id = a.employee_id and d.archived_at is null and d.delivered_on = dl.delivered_on)
      and not exists (select 1 from public.deliveries d
        where d.employee_id = a.employee_id and d.archived_at is null
          and d.delivered_on > dl.delivered_on and d.delivered_on <= a.work_date);
    if used >= 7 and used > own then
      return query select 0, format('All 7 days of maternity leave allocation for the %s delivery are used, counting another employee with the same delivery.',
        to_char(dl.delivered_on, 'FMMon FMDD, YYYY'));
      return;
    end if;
    return query select greatest(7 - used, 0), null::text;
    return;
  end if;

  select count(*) into used from public.attendance_days a
  where a.employee_id = p_employee and a.archived_at is null and a.status = p_status
    and a.work_date >= dl.delivered_on and (dl.next_on is null or a.work_date < dl.next_on)
    and a.id is distinct from p_except;
  return query select greatest(7 - used, 0), null::text;
end;
$$;

create or replace function public.statutory_leave_open(p_employee uuid, p_from date, p_to date)
returns table (work_date date, status public.attendance_status, days_left integer, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select g.day::date, k.status, c.days_left, c.reason
  from generate_series(p_from, p_to, interval '1 day') g(day)
  cross join (values ('paternity_leave'::public.attendance_status), ('solo_parent_leave'), ('vawc_leave'), ('special_leave_women'), ('maternity_leave_allocation')) k(status)
  left join public.employee_personal_details pd on pd.employee_id = p_employee
  cross join lateral public.statutory_leave_check(p_employee, g.day::date, k.status, null) c
  where public.has_permission('payroll', 'view') and p_to - p_from <= 31
    and case k.status
      when 'paternity_leave' then pd.sex = 'male' and pd.civil_status = 'married'
      when 'solo_parent_leave' then coalesce(pd.solo_parent, false)
      when 'maternity_leave_allocation' then exists (
        select 1 from public.deliveries d where d.employee_id = p_employee and d.archived_at is null
          and not exists (select 1 from public.maternity_leave_periods m
            where m.employee_id = p_employee and m.archived_at is null
              and d.delivered_on between m.starts_on and m.starts_on + m.days - 1))
      else pd.sex = 'female'
    end;
$$;
