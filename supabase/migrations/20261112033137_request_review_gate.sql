-- ATT-9: one count per employee feeds Attendance and the cutoff total.
create function public.waiting_requests(p_cutoff_id uuid)
returns table (employee_id uuid, waiting integer)
language sql
set search_path = ''
as $$
  select d.employee_id, count(*)::integer
  from public.cutoffs c
  join public.attendance_days d on d.work_date between c.period_start and c.period_end
  where c.id = p_cutoff_id and c.status in ('open', 'in_review') and c.archived_at is null
    and d.archived_at is null and d.day_decision is null
    and d.status in ('half_day', 'absent', 'leave', 'sick_leave')
  group by d.employee_id;
$$;

revoke execute on function public.waiting_requests(uuid) from public, anon;
grant execute on function public.waiting_requests(uuid) to authenticated;

create function public.cutoff_requests_must_be_decided()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  waiting integer;
begin
  select coalesce(sum(r.waiting), 0) into waiting from public.waiting_requests(old.id) r;
  if waiting > 0 then
    raise exception '% Process % under Attendance.',
      case when waiting = 1 then '1 request is still waiting.' else waiting || ' requests are still waiting.' end,
      case when waiting = 1 then 'it' else 'them' end
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cutoffs_waiting_requests before update on public.cutoffs
  for each row when (old.status = 'open' and new.status = 'in_review')
  execute function public.cutoff_requests_must_be_decided();

-- Serialize attendance changes with the cutoff's move to In review.
create function public.attendance_lock_request_cutoff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff record;
  old_date date := case when tg_op = 'UPDATE' then old.work_date else new.work_date end;
begin
  for cutoff in
    select c.status from public.cutoffs c
      where c.archived_at is null and (new.work_date between c.period_start and c.period_end
         or old_date between c.period_start and c.period_end)
      order by c.id for share
  loop
    if cutoff.status <> 'open' then
      raise exception 'This cutoff is no longer Open.' using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

create trigger attendance_days_serialize_requests before insert or update on public.attendance_days
  for each row execute function public.attendance_lock_request_cutoff();
