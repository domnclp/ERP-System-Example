-- The sheet's picker offers only the statutory kinds someone can have (PAY-27):
-- paternity leave for a married man, solo parent leave for a solo parent,
-- special leave for women and Confidential leave for a woman, the maternity
-- leave allocation once a delivery is recorded. A kind they can have but can't
-- take yet (the hire date, the delivery date, no days left) still comes back
-- with its reason. Mirrors statutoryKinds in src/lib/personal-details.ts.
create or replace function public.statutory_leave_open(p_employee uuid, p_from date, p_to date)
returns table (work_date date, status public.attendance_status, days_left integer, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select g.day::date, k.status, c.days_left, c.reason
  from generate_series(p_from, p_to, interval '1 day') g(day)
  cross join (values ('paternity_leave'::public.attendance_status), ('solo_parent_leave'), ('vawc_leave'), ('special_leave_women'), ('maternity_leave_allocation')) k(status)
  left join public.employee_personal_details pd on pd.employee_id = p_employee
  cross join lateral public.statutory_leave_check(p_employee, g.day::date, k.status, null) c
  where public.has_permission('payroll', 'view') and p_to - p_from <= 31
    and case k.status
      when 'paternity_leave' then pd.sex = 'male' and pd.civil_status = 'married'
      when 'solo_parent_leave' then coalesce(pd.solo_parent, false)
      when 'maternity_leave_allocation' then exists (
        select 1 from public.deliveries d where d.employee_id = p_employee and d.archived_at is null)
      else pd.sex = 'female'
    end;
$$;
