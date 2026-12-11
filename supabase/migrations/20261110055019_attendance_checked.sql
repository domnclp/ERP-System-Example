-- A day someone has looked at (ATT-8, Super Admin, 2026-11-10): an entry on a
-- day off or a Present day missing a time can be fine, so whoever has Payroll
-- Edit marks it checked and it stops counting as "Needs a look". The mark
-- belongs to what was checked: changing the day's attendance or times clears it.

alter table public.attendance_days
  add column checked_by uuid references auth.users (id),
  add column checked_at timestamptz;

create function public.attendance_checked_mark()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.checked_by := null;
    new.checked_at := null;
  elsif (new.status, new.time_in, new.time_out, new.work_date, new.employee_id)
        is distinct from (old.status, old.time_in, old.time_out, old.work_date, old.employee_id) then
    new.checked_by := null;
    new.checked_at := null;
  elsif (new.checked_at is null) <> (old.checked_at is null) then
    -- Who and when come from the server, never the page.
    new.checked_by := case when new.checked_at is null then null else auth.uid() end;
    new.checked_at := case when new.checked_at is null then null else now() end;
  else
    new.checked_by := old.checked_by;
    new.checked_at := old.checked_at;
  end if;
  return new;
end;
$$;

create trigger attendance_days_checked before insert or update on public.attendance_days
  for each row execute function public.attendance_checked_mark();
