-- Personal details and deliveries (REC-7, statutory leave ticket 02). They
-- decide who qualifies for statutory leave. Civil status and health are
-- sensitive under the Data Privacy Act, so only Payroll Approve reads or
-- writes them, here in the database.

create type public.sex as enum ('female', 'male');
create type public.civil_status as enum ('single', 'married', 'widowed', 'legally_separated', 'annulled');

-- One row per employee, changed in place.
create table public.employee_personal_details (
  employee_id uuid primary key references public.employees (id),
  sex public.sex,
  civil_status public.civil_status,
  solo_parent boolean not null default false,
  solo_parent_id_no text,
  solo_parent_id_expires date,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employee_personal_details_id_length check (length(solo_parent_id_no) between 1 and 40),
  -- The ID is kept only for a solo parent.
  constraint employee_personal_details_id_when_solo_parent check (solo_parent or (solo_parent_id_no is null and solo_parent_id_expires is null))
);

create trigger employee_personal_details_touch before update on public.employee_personal_details
  for each row execute function public.touch_updated_at();

-- A birth or a miscarriage, by its date. Only the date and a short note: no
-- medical details. Archived when entered by mistake (REC-1).
create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  delivered_on date not null,
  note text,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint deliveries_note_length check (length(note) <= 200)
);
create index deliveries_employee on public.deliveries (employee_id) where archived_at is null;

alter table public.employee_personal_details enable row level security;
alter table public.deliveries enable row level security;
revoke all on public.employee_personal_details, public.deliveries from anon;
revoke delete on public.employee_personal_details, public.deliveries from authenticated;

create policy "view with payroll.approve" on public.employee_personal_details for select to authenticated
  using ((select public.has_permission('payroll', 'approve')));
create policy "add with payroll.approve" on public.employee_personal_details for insert to authenticated
  with check ((select public.has_permission('payroll', 'approve')));
create policy "change with payroll.approve" on public.employee_personal_details for update to authenticated
  using ((select public.has_permission('payroll', 'approve')));

create policy "view with payroll.approve" on public.deliveries for select to authenticated
  using ((select public.has_permission('payroll', 'approve')));
create policy "add with payroll.approve" on public.deliveries for insert to authenticated
  with check ((select public.has_permission('payroll', 'approve')));
create policy "change with payroll.approve" on public.deliveries for update to authenticated
  using ((select public.has_permission('payroll', 'approve')));
