-- The month-end cutoff waits for its month (PAY-4, deductions-and-totals
-- ticket 03). Its contributions are worked out on the month's gross pay, which
-- includes every earlier cutoff ending that month, so it can't go for review
-- until each of those is approved or locked.

-- From 20261027155256_month_first_dates.sql, plus the month-end check.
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
          public.month_day(earlier.period_start) || case
            when date_trunc('month', earlier.period_start) = date_trunc('month', earlier.period_end)
            then '–' || to_char(earlier.period_end, 'FMDD')
            else ' – ' || public.month_day(earlier.period_end) end
          using errcode = '23514';
      end if;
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
