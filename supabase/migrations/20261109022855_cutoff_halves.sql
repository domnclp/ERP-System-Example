-- First and month-end cutoff marks (contribution-split ticket 02).
--
-- Cutoff dates stay free (PAY-3), so which cutoff is a month's first and which
-- is its month end is stored, not guessed from the last day of the month. A
-- month has at most one of each, and its first cutoff ends before its
-- month-end cutoff starts. Like the dates, they change only while Open.

create type public.cutoff_half as enum ('first', 'month_end');

alter table public.cutoffs
  add column pay_month date,
  add column half public.cutoff_half;

-- Existing cutoffs (fake data only, SYS-9): a period ending on its month's
-- last day was the month end; anything else was the first.
update public.cutoffs set
  pay_month = date_trunc('month', period_end)::date,
  half = case when period_end = (date_trunc('month', period_end) + interval '1 month - 1 day')::date
    then 'month_end'::public.cutoff_half else 'first'::public.cutoff_half end;

alter table public.cutoffs
  alter column pay_month set not null,
  alter column half set not null,
  add constraint cutoffs_pay_month_first_day check (pay_month = date_trunc('month', pay_month)::date);

create unique index cutoffs_one_half_per_month on public.cutoffs (pay_month, half) where archived_at is null;

-- A month's first cutoff ends before its month-end cutoff starts.
create function public.cutoff_halves_in_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.archived_at is not null then
    return new;
  end if;
  if exists (
    select 1 from public.cutoffs c
    where c.id <> new.id and c.archived_at is null and c.pay_month = new.pay_month and c.half <> new.half
      and case when new.half = 'first' then new.period_end >= c.period_start else c.period_end >= new.period_start end
  ) then
    raise exception 'A month''s first cutoff has to end before its month-end cutoff starts.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cutoffs_halves_in_order before insert or update on public.cutoffs
  for each row execute function public.cutoff_halves_in_order();

-- From 20261026152255_manual_cutoffs.sql, plus the month and mark.
create or replace function public.cutoff_dates_fixed_after_open()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'open'
     and (new.period_start, new.period_end, new.pay_day, new.pay_month, new.half)
       is distinct from (old.period_start, old.period_end, old.pay_day, old.pay_month, old.half) then
    raise exception 'Only an open cutoff''s dates can change.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- From 20261029035930_payroll_history_guards.sql, with the month end and its
-- first cutoff found by their marks.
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

    if new.half = 'month_end' then
      select c.period_start, c.period_end into earlier
        from public.cutoffs c
        where c.id <> new.id and c.archived_at is null
          and c.pay_month = new.pay_month and c.half = 'first'
          and c.status in ('open', 'in_review');
      if found then
        raise exception 'Approve % first. This is the month-end cutoff, so its SSS, PhilHealth and Pag-IBIG use that cutoff''s pay too.',
          public.period_label(earlier.period_start, earlier.period_end)
          using errcode = '23514';
      end if;
    end if;
  end if;

  if moving_back and new.half = 'first' then
    select c.period_start, c.period_end, c.status into month_end
      from public.cutoffs c
      where c.id <> new.id and c.archived_at is null
        and c.pay_month = new.pay_month and c.half = 'month_end'
        and c.status <> 'open';
    if found then
      raise exception '% is the month-end cutoff and is past Open, and its SSS, PhilHealth and Pag-IBIG use this cutoff''s pay. %',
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

-- From 20261028153521_table_versions_guard.sql: contributions were worked out
-- only on the cutoff ending the month; now on the marked month-end cutoff.
create or replace function public.contribution_version_user(p_agency public.contribution_kind, p_start date, p_id uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select min(c.period_end)
  from public.cutoffs c
  where c.archived_at is null
    and c.status in ('approved', 'locked')
    and c.period_end >= p_start
    and c.half = 'month_end'
    and not exists (
      select 1 from public.contribution_tables t
      where t.archived_at is null and t.id <> p_id and t.agency = p_agency
        and t.effective_date > p_start and t.effective_date <= c.period_end
    );
$$;
