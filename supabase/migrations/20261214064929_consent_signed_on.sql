-- PAY-6, PAY-20: the date the employee signed the consent form for a bale or a
-- deduction adjustment. It can be set once, from empty to a date, at any cutoff
-- status: it changes no amount, so a locked cutoff stays fixed (adr/0006). The
-- Payroll Edit update policies still decide who sets it.

alter table public.cash_advances add column signed_on date;
alter table public.adjustments add column signed_on date;

-- From 20261027155256_month_first_dates.sql, plus Signed on.
create or replace function public.attendance_needs_open_cutoff()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  d date;
begin
  if tg_table_name = 'cash_advances' then
    if tg_op = 'UPDATE' and old.signed_on is null and new.signed_on is not null
       and (to_jsonb(new) - 'signed_on' - 'updated_at') = (to_jsonb(old) - 'signed_on' - 'updated_at') then
      return new;
    end if;
    if not exists (select 1 from public.cutoffs c where c.id = new.cutoff_id and c.status = 'open' and c.archived_at is null) then
      raise exception 'That cutoff is past Open, so its cash advances are fixed.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and new.cutoff_id <> old.cutoff_id
       and not exists (select 1 from public.cutoffs c where c.id = old.cutoff_id and c.status = 'open') then
      raise exception 'That cutoff is past Open, so its cash advances are fixed.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and old.signed_on is not null and new.signed_on is distinct from old.signed_on then
      raise exception 'Signed on is already saved and can''t change.' using errcode = '42501';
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

-- From 20261112033609_cash_advance_requests.sql, plus Signed on.
create or replace function public.cash_advance_lock_request_cutoff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff record;
  old_cutoff uuid := case when tg_op = 'UPDATE' then old.cutoff_id else new.cutoff_id end;
begin
  if tg_op = 'UPDATE' and old.signed_on is null and new.signed_on is not null
     and (to_jsonb(new) - 'signed_on' - 'updated_at') = (to_jsonb(old) - 'signed_on' - 'updated_at') then
    return new;
  end if;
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

-- From 20261024080000_payroll_run.sql, plus Signed on. A second Signed on is a change.
create or replace function public.adjustment_needs_open_cutoff()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.signed_on is null and new.signed_on is not null
     and (to_jsonb(new) - 'signed_on' - 'updated_at') = (to_jsonb(old) - 'signed_on' - 'updated_at') then
    return new;
  end if;
  if not exists (select 1 from public.cutoffs c where c.id = new.cutoff_id and c.status = 'open' and c.archived_at is null) then
    raise exception 'Adjustments go on an open cutoff.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at') then
    raise exception 'An adjustment can''t be changed. Archive it and add a new one.' using errcode = '42501';
  end if;
  return new;
end;
$$;
