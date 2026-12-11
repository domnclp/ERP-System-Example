-- The attendance trail (Super Admin, 2026-11-12): who excused a day's late or
-- undertime and when (ATT-5), and who last entered a day's attendance and when
-- (ATT-6), so leave and absences show who put them there. Like the checked
-- mark, the server sets these, never the page.

alter table public.attendance_days
  add column excused_by uuid references auth.users (id),
  add column excused_at timestamptz,
  add column entered_at timestamptz;

-- Days saved before this keep entered_at empty (a locked cutoff's attendance
-- can't change); the page reads created_at for them. Who excused them wasn't kept.

create function public.attendance_trail()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.entered_by := coalesce(auth.uid(), new.entered_by);
    new.entered_at := now();
    new.excused_by := case when new.excused then auth.uid() end;
    new.excused_at := case when new.excused then now() end;
    return new;
  end if;

  if (new.status, new.time_in, new.time_out) is distinct from (old.status, old.time_in, old.time_out) then
    new.entered_by := auth.uid();
    new.entered_at := now();
  else
    new.entered_by := old.entered_by;
    new.entered_at := old.entered_at;
  end if;

  if new.excused is distinct from old.excused then
    new.excused_by := case when new.excused then auth.uid() end;
    new.excused_at := case when new.excused then now() end;
  else
    new.excused_by := old.excused_by;
    new.excused_at := old.excused_at;
  end if;
  return new;
end;
$$;

create trigger attendance_days_trail before insert or update on public.attendance_days
  for each row execute function public.attendance_trail();
