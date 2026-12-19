-- PAY-25: the Employer's phone numbers and email, for the certificate of employment's
-- letterhead. The Employer's policies already let Payroll View read them and only the
-- Super Admin change them; nobody inserts or deletes the row.
alter table public.employer
  add column phone_numbers text check (char_length(phone_numbers) <= 100),
  add column email text check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254);

-- PAY-25. The letterhead and the Approved by signatory, for Employees View without
-- Payroll View (the Employer needs Payroll View). The business name falls back to the
-- registered name, as on the payslip, and an archived signatory drops out.
create function public.employer_letterhead()
returns table (business_name text, address text, phone_numbers text, email text, approved_by_name text)
language sql stable security definer set search_path = '' as $$
  select coalesce(e.business_name, e.registered_name), e.address, e.phone_numbers, e.email, a.display_name
  from public.employer e
  left join public.admin_accounts a on a.user_id = e.approved_by and a.archived_at is null
  where public.has_permission('employees', 'view');
$$;

revoke execute on function public.employer_letterhead from public, anon;
grant execute on function public.employer_letterhead to authenticated;
