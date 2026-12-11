-- The CSV import takes each session's time in and out (attendance-sessions
-- ticket 06). Rows come in as present; the sessions trigger works out Present or
-- Half day from the times. A day entered by hand is still never overwritten.

create or replace function public.import_attendance_days(p_cutoff_id uuid, p_days jsonb)
returns table (added integer, updated integer, skipped integer[])
language plpgsql set search_path = ''
as $$
declare
  cutoff public.cutoffs%rowtype;
begin
  select * into cutoff from public.cutoffs
  where id = p_cutoff_id and archived_at is null and status = 'open';
  if not found then
    raise exception 'Choose an open cutoff to import attendance.' using errcode = '23514';
  end if;
  if jsonb_array_length(p_days) > 5000 or exists (
    select 1 from jsonb_to_recordset(p_days) as d(work_date date)
    where d.work_date is null or d.work_date not between cutoff.period_start and cutoff.period_end
  ) then
    raise exception 'Check that the import has at most 5,000 rows and every day is in the cutoff.' using errcode = '23514';
  end if;

  return query
    with days as materialized (
      select gen_random_uuid() as new_id, d.*
      from jsonb_to_recordset(p_days) as d(
        line integer, employee_id uuid, work_date date,
        morning_in time, morning_out time, afternoon_in time, afternoon_out time
      )
    ), written as (
      insert into public.attendance_days as current_day
        (id, employee_id, work_date, morning_in, morning_out, afternoon_in, afternoon_out, status, source)
      select new_id, employee_id, work_date, morning_in, morning_out, afternoon_in, afternoon_out, 'present', 'import'
      from days
      order by employee_id, work_date
      on conflict (employee_id, work_date) where archived_at is null do update
      set morning_in = excluded.morning_in, morning_out = excluded.morning_out,
          afternoon_in = excluded.afternoon_in, afternoon_out = excluded.afternoon_out,
          status = excluded.status
      where current_day.source = 'import'
      returning id, employee_id, work_date
    )
    select count(*) filter (where written.id = days.new_id)::integer,
      count(*) filter (where written.id <> days.new_id)::integer,
      coalesce(array_agg(days.line order by days.line) filter (where written.id is null), '{}')
    from days left join written using (employee_id, work_date);
end;
$$;
