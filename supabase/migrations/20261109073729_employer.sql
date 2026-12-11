-- The Employer (employer spec): the business as BIR sees it, a sole
-- proprietorship the Proprietress signs for. One record with its tax details
-- and the two admins who sign payslips. Anyone with Payroll View reads it;
-- only the Super Admin changes it. Being a signatory gives no access.

create table public.employer (
  id boolean primary key default true check (id),
  registered_name text check (char_length(registered_name) <= 150),
  business_name text check (char_length(business_name) <= 150),
  -- 123-456-789 or 123-456-789-000 (with the branch code).
  tin text check (tin ~ '^\d{3}-\d{3}-\d{3}(-\d{3})?$'),
  address text check (char_length(address) <= 300),
  zip_code text check (zip_code ~ '^\d{4}$'),
  rdo_code text check (rdo_code ~ '^\d{1,3}$'),
  approved_by uuid references public.admin_accounts (user_id),
  prepared_by uuid references public.admin_accounts (user_id),
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);

create trigger employer_touch before update on public.employer
  for each row execute function public.touch_updated_at();

-- A signatory must be a live admin when picked.
create function public.employer_signatories_live()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.admin_accounts a
    where a.user_id in (new.approved_by, new.prepared_by) and a.archived_at is not null
      and (a.user_id is distinct from old.approved_by or new.approved_by is distinct from old.approved_by)
      and (a.user_id is distinct from old.prepared_by or new.prepared_by is distinct from old.prepared_by)
  ) then
    raise exception 'Choose an admin whose account isn''t archived.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger employer_signatories_live before update on public.employer
  for each row execute function public.employer_signatories_live();

-- Day one reads like before: the one live admin in each signing role.
insert into public.employer (approved_by, prepared_by)
select
  (select min(a.user_id::text)::uuid from public.admin_accounts a join public.roles r on r.id = a.role_id
    where r.name = 'Proprietress' and r.archived_at is null and a.archived_at is null
    having count(*) = 1),
  (select min(a.user_id::text)::uuid from public.admin_accounts a join public.roles r on r.id = a.role_id
    where r.name = 'Payroll Administrator' and r.archived_at is null and a.archived_at is null
    having count(*) = 1);

alter table public.employer enable row level security;
revoke all on public.employer from anon;
revoke insert, delete on public.employer from authenticated;

create policy "view with payroll.view" on public.employer for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "change as super admin" on public.employer for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

-- The payslip's signature names now come from the Employer record, not from
-- roles named Payroll Administrator and Proprietress. Still only to someone
-- with Payroll View, and an archived signatory drops out.
create or replace function public.payslip_signatories()
returns table (role_name text, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.kind, a.display_name
  from public.employer e
  cross join lateral (values ('prepared_by', e.prepared_by), ('approved_by', e.approved_by)) as s(kind, user_id)
  join public.admin_accounts a on a.user_id = s.user_id
  where public.has_permission('payroll', 'view')
    and a.archived_at is null;
$$;
