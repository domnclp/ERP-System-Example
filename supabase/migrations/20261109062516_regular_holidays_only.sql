-- Holidays (PAY-17, 2026-11-09): only a regular holiday pays without work, so
-- only a regular holiday can be marked Holiday. A special non-working day is no
-- work, no pay. A regular holiday is worked or Holiday, never Absent or annual
-- leave, so it can't be counted as missed or use up leave. Payroll turns a
-- passed regular holiday into Holiday by itself, so the paid holiday kinds
-- setting is gone.

create or replace function public.attendance_holiday_on_holiday()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  regular boolean := exists (
    select 1 from public.holidays h
    where h.holiday_date = new.work_date and h.archived_at is null and h.kind = 'regular'
  );
begin
  if new.archived_at is not null then
    return new;
  end if;
  if new.status::text = 'holiday' and not regular then
    raise exception 'Only a regular holiday can be marked Holiday. A special non-working day is no work, no pay.' using errcode = '23514';
  end if;
  if new.status::text in ('absent', 'leave') and regular then
    raise exception 'A regular holiday is paid without work. Mark it Holiday, or Present if they worked.' using errcode = '23514';
  end if;
  return new;
end;
$$;

alter table public.payroll_settings drop column paid_holiday_kinds;
