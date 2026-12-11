-- A Holiday attendance status (contribution-split ticket 05). A day marked
-- Holiday is paid as holiday pay, whatever the holiday's kind or the rest day,
-- so days PAY-17's rules leave out (a special non-working day, or a holiday
-- on a rest day) can still be paid. Only a day off in the holiday calendar
-- can be marked Holiday: a special working day is a normal working day.

alter type public.attendance_status add value 'holiday';

create function public.attendance_holiday_on_holiday()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status::text = 'holiday' and new.archived_at is null and not exists (
    select 1 from public.holidays h
    where h.holiday_date = new.work_date and h.archived_at is null and h.kind in ('regular', 'special_non_working')
  ) then
    raise exception 'Only a holiday can be marked Holiday. Add it under Payroll › Holidays first.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger attendance_days_holiday_on_holiday before insert or update on public.attendance_days
  for each row execute function public.attendance_holiday_on_holiday();
