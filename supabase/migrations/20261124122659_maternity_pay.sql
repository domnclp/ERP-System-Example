-- Maternity pay (PAY-27, RA 11210). A Payroll approver enters the SSS
-- maternity benefit and picks an open cutoff; the app works out the salary
-- differential (lib/maternity-pay.ts) and adds two adjustments to that cutoff:
-- the maternity benefit advance and the differential. The period records the
-- benefit and the cutoff, and then it can't change or be archived.

alter table public.maternity_leave_periods
  add column sss_benefit numeric(12, 2),
  add column paid_cutoff_id uuid references public.cutoffs (id),
  add constraint maternity_leave_periods_benefit check (sss_benefit > 0),
  add constraint maternity_leave_periods_paid check ((sss_benefit is null) = (paid_cutoff_id is null));

-- From 20261124083010_maternity_leave_periods.sql, plus the pay rules on update.
create or replace function public.maternity_leave_period_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pd public.employee_personal_details;
  c public.cutoffs;
  last_day date := new.starts_on + new.days - 1;
begin
  if tg_op = 'UPDATE' then
    if old.paid_cutoff_id is not null then
      raise exception 'Her maternity pay is added, so this period can''t change. Correct it with an adjustment on a later cutoff.' using errcode = '23514';
    end if;
    if old.archived_at is not null then
      raise exception 'An archived maternity leave period can''t be restored. Record it again.' using errcode = '23514';
    end if;
    if (to_jsonb(new) - 'archived_at' - 'sss_benefit' - 'paid_cutoff_id') <> (to_jsonb(old) - 'archived_at' - 'sss_benefit' - 'paid_cutoff_id') then
      raise exception 'A maternity leave period can''t be changed. Archive it and record it again.' using errcode = '23514';
    end if;
    if new.paid_cutoff_id is not null then
      if new.archived_at is not null then
        raise exception 'An archived maternity leave period gets no pay.' using errcode = '23514';
      end if;
      if not exists (select 1 from public.cutoffs x where x.id = new.paid_cutoff_id and x.status = 'open' and x.archived_at is null) then
        raise exception 'Maternity pay goes on an open cutoff. Choose an open one.' using errcode = '23514';
      end if;
    end if;
    return new;
  end if;

  select * into pd from public.employee_personal_details where employee_id = new.employee_id;
  if pd.sex is distinct from 'female' then
    raise exception 'Maternity leave is for a woman. Set the sex to Female on the employee page.' using errcode = '23514';
  end if;
  if new.days = 120 and not pd.solo_parent then
    raise exception '120 days is for a solo parent. Mark her as a solo parent first, or choose 105 days.' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.maternity_leave_periods m
    where m.employee_id = new.employee_id and m.archived_at is null
      and m.starts_on <= last_day and new.starts_on <= m.starts_on + m.days - 1
  ) then
    raise exception 'She already has maternity leave on some of these days. Archive that period first.' using errcode = '23514';
  end if;
  -- Its days are written now, so no cutoff over them may be past Open (adr/0006).
  select * into c from public.cutoffs
  where archived_at is null and status <> 'open'
    and period_start <= last_day and new.starts_on <= period_end
  order by period_start
  limit 1;
  if found then
    raise exception 'The % cutoff is past Open, so its days can''t become maternity leave. Start the period after it.',
      public.period_label(c.period_start, c.period_end) using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Records the benefit and the cutoff on the period and adds both adjustments,
-- in one transaction. Runs as the caller, so RLS and the adjustment rules
-- apply. Both are untaxed (PAY-14): the advance is the SSS benefit, and the
-- differential stays untaxed until the accountant answers (open questions).
-- A ₱0 differential adds no adjustment.
create function public.add_maternity_pay(p_period uuid, p_cutoff uuid, p_benefit numeric, p_differential numeric)
returns void
language plpgsql
set search_path = ''
as $$
declare
  m public.maternity_leave_periods;
  what text;
begin
  update public.maternity_leave_periods set sss_benefit = p_benefit, paid_cutoff_id = p_cutoff
  where id = p_period and archived_at is null and paid_cutoff_id is null
  returning * into m;
  if not found then
    raise exception 'This maternity leave is archived or its pay is already added. Reload the page.' using errcode = '23514';
  end if;
  what := 'maternity leave ' || public.period_label(m.starts_on, m.starts_on + m.days - 1) || to_char(m.starts_on + m.days - 1, ', YYYY');
  insert into public.adjustments (employee_id, cutoff_id, amount, reason, taxable)
    values (m.employee_id, p_cutoff, p_benefit, 'Maternity benefit advance, ' || what, false);
  if p_differential > 0 then
    insert into public.adjustments (employee_id, cutoff_id, amount, reason, taxable)
      values (m.employee_id, p_cutoff, p_differential, 'Salary differential, ' || what, false);
  end if;
end;
$$;
revoke execute on function public.add_maternity_pay(uuid, uuid, numeric, numeric) from public, anon;
grant execute on function public.add_maternity_pay(uuid, uuid, numeric, numeric) to authenticated;
