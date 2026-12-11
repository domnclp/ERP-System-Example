-- Confidential leave (PAY-27, RA 9262 Sec. 43): a woman, 10 working days a
-- year with full pay, plus the extra days a protection order gives that year.
-- Kept confidential (RA 9262 Sec. 44): only Payroll Approve reads the
-- extensions, and nothing shown names the law's reason.

-- Extra days for one employee and year. The order's reference is the only note.
create table public.confidential_leave_extensions (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  year integer not null,
  extra_days integer not null,
  order_ref text not null,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint confidential_leave_extensions_year check (year between 2000 and 2100),
  constraint confidential_leave_extensions_days check (extra_days between 1 and 366),
  constraint confidential_leave_extensions_ref_length check (length(btrim(order_ref)) between 1 and 80)
);
create index confidential_leave_extensions_employee on public.confidential_leave_extensions (employee_id, year) where archived_at is null;

alter table public.confidential_leave_extensions enable row level security;
revoke all on public.confidential_leave_extensions from anon;
revoke delete on public.confidential_leave_extensions from authenticated;

create policy "view with payroll.approve" on public.confidential_leave_extensions for select to authenticated
  using ((select public.has_permission('payroll', 'approve')));
create policy "add with payroll.approve" on public.confidential_leave_extensions for insert to authenticated
  with check ((select public.has_permission('payroll', 'approve')));
create policy "change with payroll.approve" on public.confidential_leave_extensions for update to authenticated
  using ((select public.has_permission('payroll', 'approve')));

create or replace function public.attendance_is_day_request(p_status public.attendance_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('half_day', 'absent', 'leave', 'sick_leave', 'paternity_leave', 'solo_parent_leave', 'vawc_leave');
$$;

-- As before, with Confidential leave.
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
begin
  if p_status not in ('paternity_leave', 'solo_parent_leave', 'vawc_leave') then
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

  if pd.sex is distinct from 'male' then
    return query select 0, 'Paternity leave is for a married man. Set the sex to Male on the employee page.';
    return;
  end if;
  if pd.civil_status is distinct from 'married' then
    return query select 0, 'Paternity leave is for a married man. Set his civil status to Married on the employee page.';
    return;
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
    return query select 0, 'Paternity leave starts on or after a delivery. Record the delivery on the employee page.';
    return;
  end if;
  if dl.n > 4 then
    return query select 0, format('Paternity leave covers the first 4 deliveries only. The %s delivery is number %s.', to_char(dl.delivered_on, 'FMMon FMDD, YYYY'), dl.n);
    return;
  end if;

  select count(*) into used from public.attendance_days a
  where a.employee_id = p_employee and a.archived_at is null and a.status = 'paternity_leave'
    and a.work_date >= dl.delivered_on and (dl.next_on is null or a.work_date < dl.next_on)
    and a.id is distinct from p_except;
  return query select greatest(7 - used, 0), null::text;
end;
$$;

-- As before, with Confidential leave's message when its days are used.
create or replace function public.attendance_statutory_leave_qualifies()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
begin
  if new.archived_at is not null then
    return new;
  end if;
  select * into c from public.statutory_leave_check(new.employee_id, new.work_date, new.status, new.id);
  if not found then
    return new;
  end if;
  if c.reason is not null then
    raise exception '%', c.reason using errcode = '23514';
  end if;
  if c.days_left < 1 then
    if new.status = 'vawc_leave' then
      raise exception 'All Confidential leave days for % are used. Extra days need a protection order, entered on the employee page.', extract(year from new.work_date) using errcode = '23514';
    end if;
    if new.status = 'solo_parent_leave' then
      raise exception 'All 7 days of solo parent leave for % are used.', extract(year from new.work_date) using errcode = '23514';
    end if;
    raise exception 'All 7 days of paternity leave for this delivery are used.' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- As before, with Confidential leave.
create or replace function public.statutory_leave_open(p_employee uuid, p_from date, p_to date)
returns table (work_date date, status public.attendance_status, days_left integer, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select g.day::date, k.status, c.days_left, c.reason
  from generate_series(p_from, p_to, interval '1 day') g(day)
  cross join (values ('paternity_leave'::public.attendance_status), ('solo_parent_leave'), ('vawc_leave')) k(status)
  cross join lateral public.statutory_leave_check(p_employee, g.day::date, k.status, null) c
  where public.has_permission('payroll', 'view') and p_to - p_from <= 31;
$$;
