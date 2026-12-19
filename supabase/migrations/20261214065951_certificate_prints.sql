-- REC-8: each certificate of employment print, with its number, who printed it and
-- when, whether it showed pay, and who released it to the employee and when.
-- A print is used from the moment it exists, so nothing deletes it (adr/0003) and
-- it has no archive. Who and when come from the defaults and the triggers only.
create table public.certificate_prints (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  -- The certificate number, shown YYYY-NNNN: the print year in Manila and a count within it.
  print_year smallint not null,
  sequence integer not null check (sequence > 0),
  with_pay boolean not null default false,
  printed_by uuid not null default auth.uid() references auth.users (id),
  printed_at timestamptz not null default now(),
  released_by uuid references auth.users (id),
  released_at timestamptz,
  unique (print_year, sequence),
  check ((released_by is null) = (released_at is null))
);

create index certificate_prints_employee on public.certificate_prints (employee_id, printed_at desc);

alter table public.certificate_prints enable row level security;
revoke all on public.certificate_prints from anon, authenticated;
grant select on public.certificate_prints to authenticated;
grant insert (employee_id, with_pay) on public.certificate_prints to authenticated;
-- Release only. The trigger sets released_at to now() and released_by to the caller, whatever is sent.
grant update (released_at) on public.certificate_prints to authenticated;

create policy "view with employees.view" on public.certificate_prints for select to authenticated
  using ((select public.has_permission('employees', 'view')));
-- Pay on a certificate needs Payroll View, so a print never claims pay its printer couldn't see.
create policy "print with employees.view" on public.certificate_prints for insert to authenticated
  with check ((select public.has_permission('employees', 'view'))
    and (not with_pay or (select public.has_permission('payroll', 'view'))));
create policy "release with employees.view" on public.certificate_prints for update to authenticated
  using ((select public.has_permission('employees', 'view')))
  with check ((select public.has_permission('employees', 'view')));

-- REC-8: the next number in the print's Manila year. The lock keeps two prints at once
-- from taking the same number.
create function public.certificate_print_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.print_year := extract(year from new.printed_at at time zone 'Asia/Manila');
  perform pg_advisory_xact_lock(hashtext('certificate_prints'), new.print_year);
  select coalesce(max(p.sequence), 0) + 1 into new.sequence
    from public.certificate_prints p where p.print_year = new.print_year;
  return new;
end;
$$;

create trigger certificate_print_number before insert on public.certificate_prints
  for each row execute function public.certificate_print_number();

-- REC-8: release is the only change, once, from empty, by the caller, now.
create function public.certificate_print_release()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.released_at is not null then
    raise exception 'This certificate is already marked as released.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'released_by' - 'released_at') <> (to_jsonb(old) - 'released_by' - 'released_at') then
    raise exception 'A certificate print can''t be changed.' using errcode = '42501';
  end if;
  new.released_by := auth.uid();
  new.released_at := now();
  return new;
end;
$$;

create trigger certificate_print_release before update on public.certificate_prints
  for each row execute function public.certificate_print_release();

revoke execute on function public.certificate_print_number from public, anon, authenticated;
revoke execute on function public.certificate_print_release from public, anon, authenticated;

-- From 20261208050108_itinerary_admin_names.sql, plus Employees View: the certificate
-- prints list shows who printed and released each one (REC-8).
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
      or public.has_permission('inventory', 'view') or public.has_permission('itinerary', 'view')
      or public.has_permission('employees', 'view'));
$$;
