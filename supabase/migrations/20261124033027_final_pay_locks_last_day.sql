-- Final pay locks the last day of work (PAY-26, final-pay ticket 04). Once a
-- saved payslip is marked final pay for an employee's last day of work, that
-- date can't change to another one (ADR-0006). Going back to Active clears it
-- and is allowed; the saved payslip stays. A rehire who leaves again gets a
-- new date and a new final pay (decision 22).

create function public.employees_last_day_locked_by_final_pay()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.separated_on is not null and new.separated_on is not null
    and new.separated_on <> old.separated_on and exists (
      select 1 from public.payslips p
      where p.employee_id = new.id and p.archived_at is null
        and p.lines -> 'finalPay' ->> 'separatedOn' = old.separated_on::text
    ) then
    raise exception '%''s final pay is approved with % as the last day of work. To change it, send that cutoff back first.',
      new.first_name, to_char(old.separated_on, 'FMMonth FMDD, YYYY')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employees_last_day_locked_by_final_pay before update of separated_on on public.employees
  for each row execute function public.employees_last_day_locked_by_final_pay();
