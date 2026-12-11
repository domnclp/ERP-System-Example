-- Names for the trail on attendance and payroll ("Approved by Ana Cruz"). An
-- admin without Users View can read only their own account, so this gives
-- just the names (no email or role) of the ids asked for, archived admins
-- included, to anyone with Payroll View.
create function public.admin_names(p_ids uuid[])
returns table (user_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, a.display_name
  from public.admin_accounts a
  where a.user_id = any (p_ids)
    and public.has_permission('payroll', 'view');
$$;

revoke execute on function public.admin_names from public, anon;
grant execute on function public.admin_names to authenticated;
