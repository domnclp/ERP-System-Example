-- Dates in database messages read month first, like the app (Super Admin,
-- 2026-10-27): "Nov 30 is Bonifacio Day", "The cutoff for Oct 27, 2026 is past
-- Open". Each function is its latest version with only the date wording changed.

-- "Nov 30", or "Sept 24": September is "Sept", as src/lib/dates.ts writes it.
create function public.month_day(d date)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(to_char(d, 'Mon FMDD'), 'Sep ', 'Sept ');
$$;

-- From 20261024061500_attendance.sql.
create or replace function public.attendance_needs_open_cutoff()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  d date;
begin
  if tg_table_name = 'cash_advances' then
    if not exists (select 1 from public.cutoffs c where c.id = new.cutoff_id and c.status = 'open' and c.archived_at is null) then
      raise exception 'That cutoff is past Open, so its cash advances are fixed.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and new.cutoff_id <> old.cutoff_id
       and not exists (select 1 from public.cutoffs c where c.id = old.cutoff_id and c.status = 'open') then
      raise exception 'That cutoff is past Open, so its cash advances are fixed.' using errcode = '42501';
    end if;
    return new;
  end if;

  d := new.work_date;
  if not public.cutoff_open_for(d) or (tg_op = 'UPDATE' and not public.cutoff_open_for(old.work_date)) then
    raise exception 'The cutoff for %, % is past Open, so its attendance is fixed.', public.month_day(d), extract(year from d)
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- From 20261026163054_pay_day_before_review.sql.
create or replace function public.cutoff_pay_day_is_working_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  reason text;
begin
  if tg_op = 'UPDATE' and new.pay_day = old.pay_day then
    return new;
  end if;

  reason := public.pay_day_off_reason(new.pay_day);
  if reason is not null then
    raise exception '% is %. Choose a working day.', public.month_day(new.pay_day), reason
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- From 20261026163054_pay_day_before_review.sql.
create or replace function public.cutoff_status_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  moving_back boolean;
  reason text;
begin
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
