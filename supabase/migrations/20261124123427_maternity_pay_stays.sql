-- Maternity pay stays once added (PAY-27). Its two adjustments are linked to
-- their period and can't be removed: the period can't take its pay again, so
-- removing one would leave her unpaid.

alter table public.adjustments
  add column maternity_leave_period_id uuid references public.maternity_leave_periods (id);

create function public.adjustment_keeps_maternity_pay()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.maternity_leave_period_id is not null and new.archived_at is not null then
    raise exception 'This is her maternity pay, so it can''t be removed. Correct it with another adjustment.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger adjustments_keep_maternity_pay before update on public.adjustments
  for each row execute function public.adjustment_keeps_maternity_pay();

-- From 20261124122659_maternity_pay.sql, plus the link to the period.
create or replace function public.add_maternity_pay(p_period uuid, p_cutoff uuid, p_benefit numeric, p_differential numeric)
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
  insert into public.adjustments (employee_id, cutoff_id, amount, reason, taxable, maternity_leave_period_id)
    values (m.employee_id, p_cutoff, p_benefit, 'Maternity benefit advance, ' || what, false, m.id);
  if p_differential > 0 then
    insert into public.adjustments (employee_id, cutoff_id, amount, reason, taxable, maternity_leave_period_id)
      values (m.employee_id, p_cutoff, p_differential, 'Salary differential, ' || what, false, m.id);
  end if;
end;
$$;
