-- A next-day time out can't run past the next day's first time (ATT-6), so
-- the same minutes are never counted on both days. The check runs after the
-- whole statement, so a sheet saving both days in one write is judged on the
-- result.
create function public.attendance_days_no_overlap()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.archived_at is null and exists (
    select 1
    from public.attendance_days a
    join public.attendance_days b
      on b.employee_id = a.employee_id and b.work_date = a.work_date + 1 and b.archived_at is null
    where a.employee_id = new.employee_id
      and a.work_date in (new.work_date - 1, new.work_date)
      and a.archived_at is null and a.ends_next_day and a.afternoon_out is not null
      and a.afternoon_out > least(b.morning_in, b.morning_out, b.afternoon_in,
        case when not b.ends_next_day then b.afternoon_out end)
  ) then
    raise exception 'A next-day time out must be before the next day''s time in.' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke all on function public.attendance_days_no_overlap() from public, anon, authenticated;

create constraint trigger attendance_days_no_overlap
  after insert or update on public.attendance_days
  for each row execute function public.attendance_days_no_overlap();
