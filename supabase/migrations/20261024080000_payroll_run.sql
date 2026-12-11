-- Payroll phase 5: the payroll run. A cutoff moves Open → In review →
-- Approved → Locked. Approving saves each payslip exactly as computed, so later
-- changes to rates, holidays or settings never alter a payroll already paid. A
-- locked cutoff never changes; a mistake found later is an adjustment on a
-- later, open cutoff (adr/0003: nothing is deleted).

-- ---------------------------------------------------------------------------
-- Status changes: who may move a cutoff where, and the record of each move
-- ---------------------------------------------------------------------------

-- The reason for the latest move (required when sending a cutoff back).
alter table public.cutoffs add column status_note text;

create table public.cutoff_events (
  id uuid primary key default gen_random_uuid(),
  cutoff_id uuid not null references public.cutoffs (id),
  from_status public.cutoff_status not null,
  to_status public.cutoff_status not null,
  note text,
  actor uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);

create function public.cutoff_status_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  moving_back boolean;
begin
  if new.status = old.status then
    return new;
  end if;
  if old.status = 'locked' then
    raise exception 'A locked cutoff never changes. Correct it with an adjustment on a later cutoff.' using errcode = '42501';
  end if;

  moving_back := (old.status, new.status) in (('in_review', 'open'), ('approved', 'in_review'), ('approved', 'open'));
  if not (moving_back or (old.status, new.status) in (('open', 'in_review'), ('in_review', 'approved'), ('approved', 'locked'))) then
    raise exception 'A cutoff can''t go from % to %.', old.status, new.status using errcode = '42501';
  end if;

  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' then
    if old.status in ('open', 'in_review') and new.status in ('open', 'in_review') then
      if not public.has_permission('payroll', 'edit') then
        raise exception 'Sending a cutoff for review needs the Payroll Edit permission.' using errcode = '42501';
      end if;
    elsif not public.has_permission('payroll', 'approve') then
      raise exception 'Approving, locking or reopening an approved cutoff needs the Payroll Approve permission.' using errcode = '42501';
    end if;
  end if;

  if moving_back and length(trim(coalesce(new.status_note, ''))) = 0 then
    raise exception 'Say why the cutoff is going back.' using errcode = '23514';
  end if;
  if new.status = 'approved' and not exists (
    select 1 from public.payslips p where p.cutoff_id = new.id and p.archived_at is null
  ) then
    raise exception 'Save the payslips before approving.' using errcode = '23514';
  end if;

  -- Leaving Approved for an earlier step: the saved payslips no longer stand.
  if old.status = 'approved' and new.status in ('open', 'in_review') then
    update public.payslips set archived_at = now() where cutoff_id = new.id and archived_at is null;
  end if;

  insert into public.cutoff_events (cutoff_id, from_status, to_status, note, actor)
  values (new.id, old.status, new.status, nullif(trim(coalesce(new.status_note, '')), ''), auth.uid());
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Saved payslips (written when a cutoff is approved)
-- ---------------------------------------------------------------------------

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  cutoff_id uuid not null references public.cutoffs (id),
  employee_id uuid not null references public.employees (id),
  -- Every line of the payslip as computed (src/lib/payslip.ts, serialized).
  lines jsonb not null,
  gross numeric(12, 2) not null,
  net numeric(12, 2) not null,
  saved_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create unique index payslips_one_per_cutoff
  on public.payslips (cutoff_id, employee_id) where archived_at is null;

-- Payslips are written only while the cutoff is in review (just before
-- approving) and are never edited; going back archives them.
create function public.payslips_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.cutoffs c where c.id = new.cutoff_id and c.status = 'in_review') then
      raise exception 'Payslips are saved only when an in-review cutoff is approved.' using errcode = '42501';
    end if;
    return new;
  end if;
  if (to_jsonb(new) - 'archived_at') <> (to_jsonb(old) - 'archived_at') or old.archived_at is not null then
    raise exception 'A saved payslip can''t be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Adjustments: corrections carried into an open cutoff
-- ---------------------------------------------------------------------------

create table public.adjustments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  -- The open cutoff the adjustment is paid or deducted in.
  cutoff_id uuid not null references public.cutoffs (id),
  -- Positive adds to net pay, negative takes from it.
  amount numeric(12, 2) not null check (amount <> 0),
  reason text not null check (length(trim(reason)) > 0),
  -- The cutoff being corrected, when it's a correction of a locked one.
  corrects_cutoff_id uuid references public.cutoffs (id),
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create function public.adjustment_needs_open_cutoff()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.cutoffs c where c.id = new.cutoff_id and c.status = 'open' and c.archived_at is null) then
    raise exception 'Adjustments go on an open cutoff.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at') then
    raise exception 'An adjustment can''t be changed. Archive it and add a new one.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers and access
-- ---------------------------------------------------------------------------

create trigger cutoffs_status_rules before update on public.cutoffs
  for each row execute function public.cutoff_status_rules();
create trigger payslips_rules before insert or update on public.payslips
  for each row execute function public.payslips_rules();
create trigger adjustments_touch before update on public.adjustments
  for each row execute function public.touch_updated_at();
create trigger adjustments_open_cutoff before insert or update on public.adjustments
  for each row execute function public.adjustment_needs_open_cutoff();

alter table public.cutoff_events enable row level security;
alter table public.payslips enable row level security;
alter table public.adjustments enable row level security;

revoke all on public.cutoff_events, public.payslips, public.adjustments from anon;
revoke insert, update, delete on public.cutoff_events from authenticated;
revoke delete on public.payslips, public.adjustments from authenticated;

create policy "view with payroll.view" on public.cutoff_events for select to authenticated
  using (public.has_permission('payroll', 'view'));

create policy "view with payroll.view" on public.payslips for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "save with payroll.approve" on public.payslips for insert to authenticated
  with check (public.has_permission('payroll', 'approve') and saved_by = auth.uid());
create policy "archive with payroll.approve" on public.payslips for update to authenticated
  using (public.has_permission('payroll', 'approve'));

create policy "view with payroll.view" on public.adjustments for select to authenticated
  using (public.has_permission('payroll', 'view'));
create policy "add with payroll.edit" on public.adjustments for insert to authenticated
  with check (public.has_permission('payroll', 'edit') and created_by = auth.uid());
create policy "archive with payroll.edit" on public.adjustments for update to authenticated
  using (public.has_permission('payroll', 'edit'));
