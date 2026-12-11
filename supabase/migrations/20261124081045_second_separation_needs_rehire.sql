-- A second separation needs a rehire (PAY-26, final-pay decision 22). Once
-- final pay is saved for a last day of work, a new last day of work is
-- allowed only after attendance past the saved one: a rehire has worked since.
-- This also closes the way round the lock through Active, which used to give
-- a date fix a second final pay. Same separation again (the same date) stays
-- allowed and gets no second final pay.

create or replace function public.employees_last_day_locked_by_final_pay()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  paid date;
begin
  if new.separated_on is null then
    return new;
  end if;
  select max((p.lines -> 'finalPay' ->> 'separatedOn')::date) into paid
    from public.payslips p
    where p.employee_id = new.id and p.archived_at is null and p.lines ? 'finalPay';
  if paid is not null and new.separated_on <> paid and not exists (
    select 1 from public.attendance_days a
    where a.employee_id = new.id and a.archived_at is null and a.work_date > paid
  ) then
    raise exception '%''s final pay is approved with % as the last day of work. To change it, send that cutoff back first. A rehire needs attendance after that day.',
      new.first_name, to_char(paid, 'FMMonth FMDD, YYYY')
      using errcode = '23514';
  end if;
  return new;
end;
$$;
