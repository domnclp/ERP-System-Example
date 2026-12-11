-- INV-11: the waiting counts page shows who counted each item, so Inventory View reads the names too.
create or replace function public.admin_names(p_ids uuid[])
returns table (user_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.user_id, a.display_name
  from public.admin_accounts a
  where a.user_id = any (p_ids)
    and (public.has_permission('payroll', 'view') or public.has_permission('attendance', 'view')
      or public.has_permission('inventory', 'view'));
$$;
