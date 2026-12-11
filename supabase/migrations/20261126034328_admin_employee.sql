-- Whether an employee is also an admin other than the Super Admin (ACC-3). Only
-- the Super Admin decides their days, so the sheet hides the decision controls
-- from everyone else. attendance_days_not_own refuses the decision either way.
create function public.is_admin_employee(p_employee_id uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select exists (
    select 1 from public.admin_accounts a join public.roles r on r.id = a.role_id
    where a.employee_id = p_employee_id and a.archived_at is null and not r.is_super_admin
  );
$function$;
revoke execute on function public.is_admin_employee(uuid) from public, anon;
