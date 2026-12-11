-- The leave benefit (leave-benefit spec, PAY-9): regular employees get annual
-- leave and sick leave, two balances a year that start again in January.
-- Someone hired during the year gets fewer days by hire month. Nobody can use
-- more than their balance, and nobody who isn't regular can use leave.

-- The yearly days and the hire-month table (Jan..Dec), on the Leave page.
alter table public.payroll_settings
  add column leave_annual_days smallint not null default 5 check (leave_annual_days between 0 and 30),
  add column leave_sick_days smallint not null default 5 check (leave_sick_days between 0 and 30),
  add column leave_by_hire_month smallint[] not null default '{5,5,4,4,3,3,3,2,2,1,1,1}'
    check (array_length(leave_by_hire_month, 1) = 12 and 0 <= all (leave_by_hire_month) and 30 >= all (leave_by_hire_month));

-- Sick leave on attendance. Annual leave keeps its 'leave' status.
alter type public.attendance_status add value 'sick_leave';

-- A set allowance is for one kind; the ones set before now are annual leave.
create type public.leave_kind as enum ('annual', 'sick');
alter table public.leave_entitlements add column kind public.leave_kind not null default 'annual';
alter table public.leave_entitlements alter column kind drop default;
drop index public.leave_entitlements_one_per_year;
create unique index leave_entitlements_one_per_year
  on public.leave_entitlements (employee_id, year, kind) where archived_at is null;

-- One employee's two balances for a year: the allowance, where it comes from,
-- and the days used. The allowance is the one set on the employee page, else 0
-- for anyone not regular (or not hired yet), else the hire-month value capped
-- at the yearly days for someone hired that year, else the yearly days. The
-- screens and the checks below all read this, so the rule lives in one place.
create function public.leave_balances(p_employee uuid, p_year int)
returns table (kind public.leave_kind, allowed numeric, source text, note text, used integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    k.kind,
    coalesce(le.days, case
      when e.employment_type <> 'regular' then 0
      when e.hire_date is not null and extract(year from e.hire_date) > p_year then 0
      when e.hire_date is not null and extract(year from e.hire_date) = p_year
        then least(s.leave_by_hire_month[extract(month from e.hire_date)::int], k.yearly)
      else k.yearly
    end)::numeric,
    case
      when le.id is not null then 'set'
      when e.employment_type <> 'regular' then 'not_regular'
      when e.hire_date is not null and extract(year from e.hire_date) >= p_year then 'hire_month'
      else 'yearly'
    end,
    le.note,
    (select count(*)::integer from public.attendance_days a
      where a.employee_id = p_employee and a.archived_at is null
        and a.status::text = k.status
        and a.work_date between make_date(p_year, 1, 1) and make_date(p_year, 12, 31))
  from public.employees e
  cross join public.payroll_settings s
  cross join lateral (values
    ('annual'::public.leave_kind, 'leave', s.leave_annual_days),
    ('sick'::public.leave_kind, 'sick_leave', s.leave_sick_days)
  ) as k(kind, status, yearly)
  left join public.leave_entitlements le
    on le.employee_id = e.id and le.year = p_year and le.kind = k.kind and le.archived_at is null
  where e.id = p_employee;
$$;

revoke execute on function public.leave_balances from public, anon;
grant execute on function public.leave_balances to authenticated;

-- A leave day past the balance, or for someone not regular, is refused.
create function public.attendance_leave_within_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.leave_kind;
  b record;
  name text;
begin
  if new.archived_at is not null or new.status::text not in ('leave', 'sick_leave') then
    return new;
  end if;
  k := case new.status::text when 'leave' then 'annual' else 'sick' end;
  name := case k when 'annual' then 'annual leave' else 'sick leave' end;
  if (select employment_type from public.employees where id = new.employee_id) <> 'regular' then
    raise exception 'Only regular employees get %.', name using errcode = '23514';
  end if;
  select * into b from public.leave_balances(new.employee_id, extract(year from new.work_date)::int) lb where lb.kind = k;
  -- This day counts once, whether it's new or changed from another status.
  if b.used - (case when tg_op = 'UPDATE' and old.status = new.status and old.archived_at is null then 1 else 0 end) + 1 > b.allowed then
    raise exception 'Only % % of % % left for %.',
      greatest(b.allowed - b.used, 0)::text,
      case when greatest(b.allowed - b.used, 0) = 1 then 'day' else 'days' end,
      name, 'is', extract(year from new.work_date)::int
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger attendance_days_leave_within_balance before insert or update on public.attendance_days
  for each row execute function public.attendance_leave_within_balance();

-- An allowance can't go below the days already used that year.
create function public.leave_entitlement_covers_used()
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
      used, case new.kind when 'annual' then 'annual leave' else 'sick leave' end, new.year
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger leave_entitlements_covers_used before insert on public.leave_entitlements
  for each row execute function public.leave_entitlement_covers_used();
