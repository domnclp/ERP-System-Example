-- Payroll Approve covers every step of the payroll run (PAY-19, Super Admin,
-- 2026-12-19): send for review, send back, approve, undo and lock. Until now an
-- approver also needed Payroll Edit. Payroll Edit still sends a cutoff for
-- review and back to Open.

alter policy "change with payroll.edit or archive" on public.cutoffs
  using ((select public.has_permission('payroll', 'edit'))
    or (select public.has_permission('payroll', 'approve'))
    or (select public.has_permission('payroll', 'delete')));
alter policy "change with payroll.edit or archive" on public.cutoffs
  rename to "change with payroll.edit, approve or archive";

-- A status move alone is left to cutoff_status_rules, which checks the
-- permission for each step. Anything else in the same update, such as a date,
-- still needs Payroll Edit, and archiving still needs Payroll Archive.
drop trigger cutoffs_guard on public.cutoffs;
create trigger cutoffs_guard before update on public.cutoffs
  for each row
  when (
    old.status = new.status
    or (to_jsonb(new) - array['status', 'status_note', 'updated_at'])
      is distinct from (to_jsonb(old) - array['status', 'status_note', 'updated_at'])
  )
  execute function public.enforce_edit_or_archive('payroll');

-- Only the permission check for Open and In review changed, from
-- 20261121073906_later_cutoff_blocks_send_back.sql.
CREATE OR REPLACE FUNCTION public.cutoff_status_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  moving_back boolean;
  reason text;
  earlier record;
  month_end record;
  later record;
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
      if not (public.has_permission('payroll', 'edit') or public.has_permission('payroll', 'approve')) then
        raise exception 'Sending a cutoff for review or back to Open needs Payroll Edit or Payroll Approve.' using errcode = '42501';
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
        raise exception 'Approve % first. This is the second cutoff, so its SSS, PhilHealth and Pag-IBIG use that cutoff''s pay too.',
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
      raise exception '% is the second cutoff and is past Open, and its SSS, PhilHealth and Pag-IBIG use this cutoff''s pay. %',
        public.period_label(month_end.period_start, month_end.period_end),
        case when month_end.status = 'locked'
          then 'It''s locked, so correct this cutoff with an adjustment instead.'
          else 'Send it back first.' end
        using errcode = '23514';
    end if;
  end if;

  -- A later approved cutoff of the pay year saved its year-end tax and wage
  -- differential from this cutoff's payslips (PAY-23, PAY-24).
  if moving_back and old.status = 'approved' then
    select c.period_start, c.period_end, c.status into later
      from public.cutoffs c
      where c.id <> new.id and c.archived_at is null
        and date_trunc('year', c.pay_month) = date_trunc('year', new.pay_month)
        and c.period_start > new.period_start
        and c.status in ('approved', 'locked')
      order by c.status = 'locked' desc, c.period_start
      limit 1;
    if found then
      raise exception '% is a later cutoff of the year and is %, and its year-end tax uses this cutoff''s payslips. %',
        public.period_label(later.period_start, later.period_end), later.status,
        case when later.status = 'locked'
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
$function$
;
