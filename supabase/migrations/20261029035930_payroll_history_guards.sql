-- Payroll history guards (ponytail audit, 2026-10-29). Each rule was checked
-- only in the app, or not at all; the database now holds it:
-- 1. Only an open cutoff can be removed, and saved payslips are set aside only
--    while their cutoff is in review (approving again) or by sending it back.
-- 2. An earlier cutoff can't go back while the month-end cutoff that used its
--    pay for SSS, PhilHealth and Pag-IBIG is past Open.
-- 3. A cutoff with live adjustments or cash advances can't be removed.
-- 4. An employee with pay in an open or in-review cutoff can't be archived.
-- 5. Payroll View can read employee and department rows, which every payroll
--    screen and report joins to.

-- "Nov 16–30", or "Oct 26 – Nov 10" across months, as the app writes a period.
create function public.period_label(p_start date, p_end date)
returns text
language sql
immutable
set search_path = ''
as $$
  select public.month_day(p_start) || case
    when date_trunc('month', p_start) = date_trunc('month', p_end) then '–' || to_char(p_end, 'FMDD')
    else ' – ' || public.month_day(p_end) end;
$$;

-- From 20261028150933_month_end_waits.sql, plus rules 1 to 3.
create or replace function public.cutoff_status_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  moving_back boolean;
  reason text;
  earlier record;
  month_end record;
begin
  if old.archived_at is null and new.archived_at is not null then
    if old.status <> 'open' then
      raise exception 'Only an open cutoff can be removed.' using errcode = '42501';
    end if;
    if exists (select 1 from public.adjustments a where a.cutoff_id = new.id and a.archived_at is null)
       or exists (select 1 from public.cash_advances b where b.cutoff_id = new.id and b.archived_at is null) then
      raise exception 'Remove this cutoff''s adjustments and cash advances first, or they''d never be paid or deducted.'
        using errcode = '23514';
    end if;
  end if;

  if new.status = old.status then
    return new;
  end if;
  if old.status = 'locked' then
    raise exception 'A locked cutoff never changes. Correct it with an adjustment on a later cutoff.' using errcode = '42501';
  end if;

  moving_back := (old.status, new.status) in (('in_review', 'open'), ('approved', 'in_review'), ('approved', 'open'));
  if not (moving_back or (old.status, new.status) in (('open', 'in_review'), ('in_review', 'approved'), ('approved', 'locked'))) then
    raise exception 'A cutoff can''t go from % to %.', old.status, new.status using errcode = '42501';
  end if;

  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' then
    if old.status in ('open', 'in_review') and new.status in ('open', 'in_review') then
      if not public.has_permission('payroll', 'edit') then
        raise exception 'Sending a cutoff for review needs the Payroll Edit permission.' using errcode = '42501';
      end if;
    elsif not public.has_permission('payroll', 'approve') then
      raise exception 'Approving, locking or reopening an approved cutoff needs the Payroll Approve permission.' using errcode = '42501';
    end if;
  end if;

  if old.status = 'open' and new.status = 'in_review' then
    reason := public.pay_day_off_reason(new.pay_day);
    if reason is not null then
      raise exception 'Change the pay day first: % is %.', public.month_day(new.pay_day), reason
        using errcode = '23514';
    end if;

    if new.period_end = (date_trunc('month', new.period_end) + interval '1 month - 1 day')::date then
      select c.period_start, c.period_end into earlier
        from public.cutoffs c
        where c.id <> new.id and c.archived_at is null
          and c.period_end < new.period_end
          and date_trunc('month', c.period_end) = date_trunc('month', new.period_end)
          and c.status in ('open', 'in_review')
        order by c.period_end
        limit 1;
      if found then
        raise exception 'Approve % first. This cutoff ends the month, so its SSS, PhilHealth and Pag-IBIG use that cutoff''s pay too.',
          public.period_label(earlier.period_start, earlier.period_end)
          using errcode = '23514';
      end if;
    end if;
  end if;

  if moving_back then
    select c.period_start, c.period_end, c.status into month_end
      from public.cutoffs c
      where c.id <> new.id and c.archived_at is null
        and c.period_end > new.period_end
        and c.period_end = (date_trunc('month', new.period_end) + interval '1 month - 1 day')::date
        and c.status <> 'open';
    if found then
      raise exception '% ends the month and is past Open, and its SSS, PhilHealth and Pag-IBIG use this cutoff''s pay. %',
        public.period_label(month_end.period_start, month_end.period_end),
        case when month_end.status = 'locked'
          then 'It''s locked, so correct this cutoff with an adjustment instead.'
          else 'Send it back first.' end
        using errcode = '23514';
    end if;
  end if;

  if moving_back and length(trim(coalesce(new.status_note, ''))) = 0 then
    raise exception 'Say why the cutoff is going back.' using errcode = '23514';
  end if;
  if new.status = 'approved' and not exists (
    select 1 from public.payslips p where p.cutoff_id = new.id and p.archived_at is null
  ) then
    raise exception 'Save the payslips before approving.' using errcode = '23514';
  end if;

  -- Leaving Approved for an earlier step: the saved payslips no longer stand.
  if old.status = 'approved' and new.status in ('open', 'in_review') then
    update public.payslips set archived_at = now() where cutoff_id = new.id and archived_at is null;
  end if;

  insert into public.cutoff_events (cutoff_id, from_status, to_status, note, actor)
  values (new.id, old.status, new.status, nullif(trim(coalesce(new.status_note, '')), ''), auth.uid());
  return new;
end;
$$;

-- From 20261024080000_payroll_run.sql, plus rule 1: a saved payslip is set
-- aside only while its cutoff is in review, or by the status trigger above
-- when the cutoff goes back (pg_trigger_depth() > 1).
create or replace function public.payslips_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.cutoffs c where c.id = new.cutoff_id and c.status = 'in_review') then
      raise exception 'Payslips are saved only when an in-review cutoff is approved.' using errcode = '42501';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - 'archived_at') <> (to_jsonb(old) - 'archived_at') or old.archived_at is not null then
    raise exception 'A saved payslip can''t be changed.' using errcode = '42501';
  end if;
  if pg_trigger_depth() = 1
     and not exists (select 1 from public.cutoffs c where c.id = new.cutoff_id and c.status = 'in_review') then
    raise exception 'Saved payslips are set aside only by sending their cutoff back.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Rule 4: archiving someone with pay still to be saved would leave it unpaid,
-- since payroll leaves archived employees out.
create function public.employee_archive_keeps_pay()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.archived_at is not null or new.archived_at is null then
    return new;
  end if;
  if exists (
    select 1 from public.attendance_days a
    join public.cutoffs c on a.work_date between c.period_start and c.period_end
    where a.employee_id = new.id and a.archived_at is null
      and c.archived_at is null and c.status in ('open', 'in_review')
  ) or exists (
    select 1 from public.cash_advances b join public.cutoffs c on c.id = b.cutoff_id
    where b.employee_id = new.id and b.archived_at is null and c.status in ('open', 'in_review')
  ) or exists (
    select 1 from public.adjustments j join public.cutoffs c on c.id = j.cutoff_id
    where j.employee_id = new.id and j.archived_at is null and c.status in ('open', 'in_review')
  ) then
    raise exception 'They have pay in a cutoff that isn''t approved yet. Mark them Resigned instead, and archive them once that cutoff is approved.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employees_archive_keeps_pay before update on public.employees
  for each row execute function public.employee_archive_keeps_pay();

-- Rule 5.
alter policy "view with employees.view" on public.employees
  using ((select public.has_permission('employees', 'view')) or (select public.has_permission('payroll', 'view')));
alter policy "view with employees.view" on public.departments
  using ((select public.has_permission('employees', 'view')) or (select public.has_permission('payroll', 'view')));
