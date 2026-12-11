-- The names signed on payslips (payslip-pdf ticket 02): "Prepared by" is the
-- admin holding the Payroll Administrator role, "Approved by" the one holding
-- the Proprietress role. Reading admin_accounts needs Users View, which a
-- payroll admin may not have, so this returns only these names, and only to
-- someone with Payroll View.
create function public.payslip_signatories()
returns table (role_name text, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.name, a.display_name
  from public.roles r
  join public.admin_accounts a on a.role_id = r.id
  where public.has_permission('payroll', 'view')
    and r.archived_at is null
    and a.archived_at is null
    and r.name in ('Payroll Administrator', 'Proprietress')
  order by r.name, a.display_name;
$$;

revoke execute on function public.payslip_signatories() from public, anon;
grant execute on function public.payslip_signatories() to authenticated;
