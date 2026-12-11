create function public.approve_cutoff(p_cutoff_id uuid, p_payslips jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.has_permission('payroll', 'approve') then
    raise exception 'Approving payroll needs Payroll Approve.' using errcode = '42501';
  end if;

  perform 1 from public.cutoffs
  where id = p_cutoff_id and archived_at is null and status = 'in_review'
  for update;
  if not found then
    raise exception 'Only a cutoff in review can be approved.' using errcode = '23514';
  end if;

  update public.payslips set archived_at = now()
  where cutoff_id = p_cutoff_id and archived_at is null;

  insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  select p_cutoff_id, employee_id, lines, gross, net
  from jsonb_to_recordset(p_payslips) as p(employee_id uuid, lines jsonb, gross numeric, net numeric);

  update public.cutoffs set status = 'approved', status_note = null
  where id = p_cutoff_id;
  if not found then
    raise exception 'You do not have permission to approve this cutoff.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.approve_cutoff(uuid, jsonb) from public, anon;
grant execute on function public.approve_cutoff(uuid, jsonb) to authenticated;

create function public.import_attendance_days(p_cutoff_id uuid, p_days jsonb)
returns table(added integer, updated integer, skipped integer[])
language plpgsql
security invoker
set search_path = ''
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
        line integer, employee_id uuid, work_date date, time_in time, time_out time
      )
    ), written as (
      insert into public.attendance_days as current_day
        (id, employee_id, work_date, time_in, time_out, status, source)
      select new_id, employee_id, work_date, time_in, time_out, 'present', 'import'
      from days
      order by employee_id, work_date
      on conflict (employee_id, work_date) where archived_at is null do update
      set time_in = excluded.time_in, time_out = excluded.time_out, status = excluded.status
      where current_day.source = 'import'
      returning id, employee_id, work_date
    )
    select count(*) filter (where written.id = days.new_id)::integer,
      count(*) filter (where written.id <> days.new_id)::integer,
      coalesce(array_agg(days.line order by days.line) filter (where written.id is null), '{}')
    from days left join written using (employee_id, work_date);
end;
$$;

revoke execute on function public.import_attendance_days(uuid, jsonb) from public, anon;
grant execute on function public.import_attendance_days(uuid, jsonb) to authenticated;
