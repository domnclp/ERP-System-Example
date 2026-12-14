-- Due dates and BIR filings (PAY-21, payroll compliance ticket 01).
-- Recorded remittances gain BIR's Monthly withholding return (BIR 1601-C)
-- filing, under the same rules. Each agency and BIR gets a due-date rule, and
-- a single month's date can be moved. Only the Super Admin changes either.

-- A remittance agency is a contribution kind or BIR. Payslip contributions keep
-- the contribution kind.
create type public.remittance_agency as enum ('sss', 'philhealth', 'pagibig', 'bir');
alter table public.remittances
  alter column agency type public.remittance_agency using agency::text::public.remittance_agency;

-- As in 20261124035731_remittance_guards.sql, with BIR's record called a filing.
create or replace function public.remittance_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_day date := (new.month + interval '1 month - 1 day')::date;
  what text := case when new.agency = 'bir' then 'filing' else 'remittance' end;
  paid text := case when new.agency = 'bir' then 'date filed' else 'date paid' end;
begin
  if tg_op = 'UPDATE' and (new.id <> old.id or new.agency <> old.agency or new.month <> old.month or new.created_at <> old.created_at) then
    raise exception 'A % stays on its agency and month. Change its %, reference number or note.', what, paid
      using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.cutoffs c
    where c.pay_month = new.month and c.half = 'month_end'
      and c.archived_at is null and c.status in ('approved', 'locked')
  ) then
    raise exception 'Record %''s % once its second cutoff is approved.', to_char(new.month, 'FMMonth'), what
      using errcode = '23514';
  end if;
  if new.paid_on < last_day then
    raise exception 'The % can''t be before %, %.', paid, public.month_day(last_day), extract(year from last_day)
      using errcode = '23514';
  end if;
  if new.paid_on > (now() at time zone 'Asia/Manila')::date then
    raise exception 'The % can''t be in the future.', paid
      using errcode = '23514';
  end if;
  new.reference_no := btrim(new.reference_no);
  new.note := nullif(btrim(new.note), '');
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

-- As in 20261124035731_remittance_guards.sql: a BIR filing also holds the
-- month's second cutoff.
create or replace function public.cutoff_keeps_remittances()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'approved' and new.status in ('open', 'in_review') and new.half = 'month_end'
     and exists (select 1 from public.remittances r where r.month = new.pay_month) then
    raise exception '%''s % recorded, so its second cutoff can''t go back. Correct it with an adjustment on a later cutoff.',
      to_char(new.pay_month, 'FMMonth YYYY'),
      case when exists (select 1 from public.remittances r where r.month = new.pay_month and r.agency <> 'bir')
        then 'remittance is' else 'BIR filing is' end
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- One rule per agency: due on day N of the next month, or on its last day when
-- day is null. December's month can have its own day of January (BIR's 15th).
create table public.due_date_rules (
  agency public.remittance_agency primary key,
  day smallint check (day between 1 and 28),
  december_day smallint check (december_day between 1 and 28)
);

insert into public.due_date_rules (agency, day, december_day) values
  ('sss', null, null),
  ('philhealth', 15, null),
  ('pagibig', 15, null),
  ('bir', 10, 15);

alter table public.due_date_rules enable row level security;
revoke all on public.due_date_rules from anon;
revoke insert, delete on public.due_date_rules from authenticated;

create policy "view with payroll.view" on public.due_date_rules for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "change as super admin" on public.due_date_rules for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

-- One agency's month due on another date. A null date sets it back to the rule;
-- the row stays (ADR 0003).
create table public.moved_due_dates (
  agency public.remittance_agency not null,
  month date not null check (month = date_trunc('month', month)::date),
  due_on date check (due_on >= (month + interval '1 month - 1 day')::date),
  primary key (agency, month)
);

alter table public.moved_due_dates enable row level security;
revoke all on public.moved_due_dates from anon;
revoke delete on public.moved_due_dates from authenticated;

create policy "view with payroll.view" on public.moved_due_dates for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "add as super admin" on public.moved_due_dates for insert to authenticated
  with check ((select public.is_super_admin()));
create policy "change as super admin" on public.moved_due_dates for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));
