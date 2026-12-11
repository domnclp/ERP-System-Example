-- A regular holiday inside a maternity leave period isn't paid on the payslip:
-- her full pay for the period already counts it, and maternity pay pays that
-- (PAY-27). The payroll needs the periods' dates, and anyone with Payroll View
-- sees it, while the periods themselves are for Payroll Approve only. This
-- gives the dates of the live periods that touch p_from to p_to, and nothing
-- else (her Maternity leave days already show on attendance).
create function public.maternity_periods_between(p_from date, p_to date)
returns table (employee_id uuid, starts_on date, ends_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select m.employee_id, m.starts_on, m.starts_on + m.days - 1
  from public.maternity_leave_periods m
  where public.has_permission('payroll', 'view') and m.archived_at is null
    and m.starts_on <= p_to and p_from <= m.starts_on + m.days - 1;
$$;
revoke execute on function public.maternity_periods_between(date, date) from public, anon;
grant execute on function public.maternity_periods_between(date, date) to authenticated;
