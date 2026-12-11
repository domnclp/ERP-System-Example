-- PAY-6, ATT-9: cash advances wait for a decision in Open cutoffs.
begin;
lock table public.cutoffs in share row exclusive mode;
do $$
begin
  if exists (select 1 from public.cutoffs where status = 'in_review' and archived_at is null) then
    raise exception 'Send cutoffs in review back to Open before adding cash advance approvals.';
  end if;
end;
$$;

alter table public.cash_advances
  add column decision text check (decision in ('approved', 'rejected')),
  add column decided_by uuid references auth.users (id),
  add column decided_at timestamptz;

create function public.cash_advance_request_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.decision is not null or new.decided_by is not null or new.decided_at is not null then
      raise exception 'Save the cash advance before deciding it.' using errcode = '42501';
    end if;
    return new;
  end if;

  if current_user = 'postgres' and new.decision is distinct from old.decision
     and public.has_permission('payroll', 'approve') then
    new.decided_by := auth.uid();
    new.decided_at := now();
    return new;
  end if;

  if (new.decision, new.decided_by, new.decided_at) is distinct from (old.decision, old.decided_by, old.decided_at) then
    raise exception 'Use the request actions to decide the cash advance.' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' then
    if (old.archived_at is null) <> (new.archived_at is null) and not public.has_permission('payroll', 'delete') then
      raise exception 'You don''t have permission to archive this.' using errcode = '42501';
    end if;
    if (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at')
       and not public.has_permission('payroll', 'edit') then
      raise exception 'You don''t have permission to edit this.' using errcode = '42501';
    end if;
  end if;
  if (new.days, new.employee_id, new.cutoff_id) is distinct from (old.days, old.employee_id, old.cutoff_id) then
    new.decision := null;
    new.decided_by := null;
    new.decided_at := null;
  end if;
  return new;
end;
$$;

drop trigger cash_advances_guard on public.cash_advances;
create trigger cash_advances_guard before insert or update on public.cash_advances
  for each row execute function public.cash_advance_request_guard();

create function public.cash_advance_lock_request_cutoff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff record;
  old_cutoff uuid := case when tg_op = 'UPDATE' then old.cutoff_id else new.cutoff_id end;
begin
  for cutoff in
    select c.status from public.cutoffs c where c.id in (old_cutoff, new.cutoff_id)
      order by c.id for share
  loop
    if cutoff.status <> 'open' then
      raise exception 'This cutoff is no longer Open.' using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

create trigger cash_advances_serialize_requests before insert or update on public.cash_advances
  for each row execute function public.cash_advance_lock_request_cutoff();

create function public.decide_cash_advance(p_id uuid, p_cutoff_id uuid, p_updated_at timestamptz, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('payroll', 'approve') then
    raise exception 'Deciding a request needs Payroll Approve.' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected', 'undo') then
    raise exception 'Choose a cash advance decision.' using errcode = '23514';
  end if;

  perform 1 from public.cutoffs where id = p_cutoff_id and status = 'open' and archived_at is null for share;
  if not found then
    raise exception 'This cutoff is no longer Open.' using errcode = '23514';
  end if;
  update public.cash_advances
    set decision = nullif(p_decision, 'undo')
    where id = p_id and cutoff_id = p_cutoff_id and archived_at is null and updated_at = p_updated_at
      and (decision is null) = (p_decision <> 'undo');
  if not found then
    raise exception 'This request has changed. Reload the sheet and try again.' using errcode = '23514';
  end if;
end;
$$;

revoke execute on function public.decide_cash_advance(uuid, uuid, timestamptz, text) from public, anon;
grant execute on function public.decide_cash_advance(uuid, uuid, timestamptz, text) to authenticated;

create or replace function public.waiting_requests(p_cutoff_id uuid)
returns table (employee_id uuid, waiting integer)
language sql
set search_path = ''
as $$
  with cutoff as (
    select id, period_start, period_end from public.cutoffs
    where id = p_cutoff_id and status in ('open', 'in_review') and archived_at is null
  ), requests as (
    select d.employee_id from cutoff c
    join public.attendance_days d on d.work_date between c.period_start and c.period_end
    where d.archived_at is null and d.day_decision is null
      and d.status in ('half_day', 'absent', 'leave', 'sick_leave')
    union all
    select a.employee_id from cutoff c join public.cash_advances a on a.cutoff_id = c.id
    where a.archived_at is null and a.decision is null
  )
  select employee_id, count(*)::integer from requests group by employee_id;
$$;
commit;
