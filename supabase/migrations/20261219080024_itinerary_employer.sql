-- ITIN-10. The business name and TIN the itinerary PDF prints, for Itinerary View and Export without
-- Payroll View or Admins View (which the Employer needs). The registered name stands in for a missing
-- business name. No other Employer detail is given, and no row comes back without both permissions.
create function public.itinerary_employer()
returns table (company text, tin text) language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(btrim(e.business_name), ''), nullif(btrim(e.registered_name), '')), e.tin
  from public.employer e
  where public.has_permission('itinerary', 'view') and public.has_permission('itinerary', 'export');
$$;

revoke execute on function public.itinerary_employer from public, anon;
grant execute on function public.itinerary_employer to authenticated;
