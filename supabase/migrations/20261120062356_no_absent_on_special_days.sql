-- A special non-working day is no work, no pay, so nobody is Absent on it
-- (ATT-6, Super Admin 2026-11-20). An Absent there would cost the next regular
-- holiday's pay (PAY-17). A day saved Absent before this keeps its entry.
create or replace function public.attendance_holiday_on_holiday()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  kind public.holiday_kind := (
    select h.kind from public.holidays h
    where h.holiday_date = new.work_date and h.archived_at is null
    limit 1
  );
begin
  if new.archived_at is not null then
    return new;
  end if;
  if new.status::text = 'holiday' and kind is distinct from 'regular' then
    raise exception 'Only a regular holiday can be marked Holiday. A special non-working day is no work, no pay.' using errcode = '23514';
  end if;
  if new.status::text in ('absent', 'leave') and kind = 'regular' then
    raise exception 'A regular holiday is paid without work. Mark it Holiday, or Present if they worked.' using errcode = '23514';
  end if;
  if new.status::text = 'absent' and kind = 'special_non_working'
     and (tg_op = 'INSERT' or old.status::text <> 'absent' or old.archived_at is not null) then
    raise exception 'A special non-working day is no work, no pay. Leave it Not worked.' using errcode = '23514';
  end if;
  return new;
end;
$$;
