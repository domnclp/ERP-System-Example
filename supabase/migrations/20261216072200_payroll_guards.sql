-- Payroll guards (security week ticket 09).
--
-- 1. Only the server approves payroll. It works the payslips out, checks the
--    admin holds Payroll Approve through their own session, then calls
--    approve_cutoff with the secret key. A browser can't call it or save
--    payslips itself, so it can't send its own amounts (adr/0001).
-- 2. A minimum wage in force on a cutoff in review, approved or locked can't
--    change or be archived (PAY-24, like the table versions in adr/0006). A
--    new wage order is a new row.

drop function public.approve_cutoff(uuid, jsonb);

create function public.approve_cutoff(p_cutoff_id uuid, p_payslips jsonb, p_approved_by uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- The server checked p_approved_by's session, its authenticator step
  -- included. These claims name them as the actor to has_permission, the
  -- payslips' saved_by, cutoff_events and the audit log.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_approved_by, 'role', 'service_role', 'aal', 'aal2')::text, true);
  if p_approved_by is null or not public.has_permission('payroll', 'approve') then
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
end;
$$;

revoke execute on function public.approve_cutoff(uuid, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.approve_cutoff(uuid, jsonb, uuid) to service_role;

drop policy "save with payroll.approve" on public.payslips;
revoke insert on public.payslips from authenticated;

-- The period end of the first cutoff in review, approved or locked that a
-- minimum wage version is in force on, on any of its days.
create function public.minimum_wage_user(p_start date, p_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select min(c.period_end)
  from public.cutoffs c
  where c.archived_at is null
    and c.status in ('in_review', 'approved', 'locked')
    and c.period_end >= p_start
    and not exists (
      select 1 from public.minimum_wages m
      where m.archived_at is null and m.id <> p_id
        and m.effective_date > p_start and m.effective_date <= c.period_start
    );
$$;

create function public.minimum_wage_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  used date;
begin
  if old.archived_at is null then
    used := public.minimum_wage_user(old.effective_date, old.id);
  end if;
  if used is not null then
    raise exception 'The cutoff ending %, % used this minimum wage, so it can''t change. Add a new one from a later date instead.',
      public.month_day(used), extract(year from used) using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.minimum_wage_user(date, uuid), public.minimum_wage_rules() from public, anon, authenticated;

create trigger minimum_wages_rules before update on public.minimum_wages
  for each row execute function public.minimum_wage_rules();
