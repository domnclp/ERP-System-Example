-- REC-1: an archived employee never in a cutoff and never linked to an account
-- can be deleted, with their daily rates, leave entitlements, previous-employer
-- pay, personal details and deliveries. Delete stays revoked on all of these;
-- this function does it in one go. Anything else that names the employee
-- (attendance, overtime, a cash advance, an adjustment, a payslip, an account)
-- makes its foreign key refuse with 23503, and nothing is deleted.
create function public.delete_employee(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('employees', 'delete') then
    raise exception 'You don''t have permission to delete employees.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.employees where id = p_id and archived_at is not null) then
    raise exception 'Archive the employee before deleting them.' using errcode = '42501';
  end if;
  delete from public.employee_rates where employee_id = p_id;
  delete from public.leave_entitlements where employee_id = p_id;
  delete from public.previous_employer_pay where employee_id = p_id;
  delete from public.deliveries where employee_id = p_id;
  delete from public.employee_personal_details where employee_id = p_id;
  delete from public.employees where id = p_id;
end;
$$;

revoke execute on function public.delete_employee(uuid) from public, anon;
grant execute on function public.delete_employee(uuid) to authenticated;
