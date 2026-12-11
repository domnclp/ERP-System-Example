-- Plain wording for a leave day past the balance: "No sick leave is left for
-- 2026.", "Only 1 day of annual leave is left for 2026.", "Only 2 days ... are left".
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
begin
  if new.archived_at is not null or new.status::text not in ('leave', 'sick_leave') then
    return new;
  end if;
  k := case new.status::text when 'leave' then 'annual' else 'sick' end;
  name := case k when 'annual' then 'annual leave' else 'sick leave' end;
  if (select employment_type from public.employees where id = new.employee_id) <> 'regular' then
    raise exception 'Only regular employees get %.', name using errcode = '23514';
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
