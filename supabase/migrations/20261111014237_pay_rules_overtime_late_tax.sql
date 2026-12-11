-- PAY-11, PAY-13 and PAY-14 as settled on 2026-11-11.

-- Late and undertime are always deducted, and overtime follows DOLE's rate for
-- each kind of day, so their two settings go. Night differential is a percent
-- of the hour's own rate: 10% is DOLE's floor, the company may pay more.
alter table public.payroll_settings
  drop column late_deduction_enabled,
  drop column overtime_percent,
  add column night_differential_percent numeric(5, 2) not null default 10
    constraint payroll_settings_night_differential check (night_differential_percent between 10 and 100);

-- An adjustment ticked Taxable counts toward withholding tax (PAY-14); off by default.
alter table public.adjustments add column taxable boolean not null default false;

-- Undertime approval (PAY-13): null is pending. It's deducted either way; the
-- decision records whether leaving early was allowed. It belongs to the times
-- it was made on, so changing the day clears it.
alter table public.attendance_days
  add column undertime_decision text check (undertime_decision in ('approved', 'not_approved')),
  add column undertime_decided_by uuid references auth.users (id),
  add column undertime_decided_at timestamptz;

create function public.attendance_undertime_decision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.undertime_decision := null;
  elsif (new.status, new.time_in, new.time_out, new.excused, new.work_date, new.employee_id)
        is distinct from (old.status, old.time_in, old.time_out, old.excused, old.work_date, old.employee_id) then
    new.undertime_decision := null;
  elsif new.undertime_decision is distinct from old.undertime_decision then
    if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' and not public.has_permission('payroll', 'approve') then
      raise exception 'Deciding undertime needs the Payroll Approve permission.' using errcode = '42501';
    end if;
  else
    new.undertime_decided_by := old.undertime_decided_by;
    new.undertime_decided_at := old.undertime_decided_at;
    return new;
  end if;
  -- Who and when come from the server, never the page.
  new.undertime_decided_by := case when new.undertime_decision is null then null else auth.uid() end;
  new.undertime_decided_at := case when new.undertime_decision is null then null else now() end;
  return new;
end;
$$;

create trigger attendance_days_undertime_decision before insert or update on public.attendance_days
  for each row execute function public.attendance_undertime_decision();

-- Approvers may not have Payroll Edit, which updating a day needs, so they
-- decide through this. The open-cutoff trigger still applies.
create function public.decide_undertime(day_id uuid, decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('payroll', 'approve') then
    raise exception 'Deciding undertime needs the Payroll Approve permission.' using errcode = '42501';
  end if;
  update public.attendance_days set undertime_decision = decision where id = day_id and archived_at is null;
  if not found then
    raise exception 'That day isn''t in the attendance any more.' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.decide_undertime(uuid, text) from public, anon;
grant execute on function public.decide_undertime(uuid, text) to authenticated;
