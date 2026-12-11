-- A pay day that stops being a working day (PAY-18). A holiday added later, or
-- a rest-day change, may land on a saved pay day; that's allowed. An Open
-- cutoff in that state can't go to review until its pay day is changed. A
-- cutoff already past Open is left alone.

-- Why a day can't be a pay day, as words for a sentence ("Bonifacio Day", "a
-- Sunday rest day"), or null for a working day. A special working day counts
-- as working.
create function public.pay_day_off_reason(d date)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select h.name from public.holidays h
      where h.holiday_date = d and h.archived_at is null and h.kind <> 'special_working'),
    case
      when not exists (select 1 from public.holidays h where h.holiday_date = d and h.archived_at is null)
       and extract(dow from d)::smallint = any (coalesce((select s.rest_days from public.payroll_settings s), '{}'))
      then 'a ' || to_char(d, 'FMDay') || ' rest day'
    end
  );
$$;

revoke all on function public.pay_day_off_reason(date) from public, anon;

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
    raise exception '% is %. Choose a working day.', to_char(new.pay_day, 'FMDD Mon'), reason
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- As before (20261024080000_payroll_run.sql), plus: Open → In review is
-- refused while the pay day isn't a working day.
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
      raise exception 'Change the pay day first: % is %.', to_char(new.pay_day, 'FMDD Mon'), reason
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
