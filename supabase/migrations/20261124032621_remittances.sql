-- Recorded remittances (PAY-21, remittance ticket 04). Once a month's second
-- cutoff is approved, Payroll Edit records each agency's payment: the date
-- paid, the reference number and a note. No amount: a remittance is the
-- list's total. Changed in place, never removed (ADR 0003).

create table public.remittances (
  id uuid primary key default gen_random_uuid(),
  agency public.contribution_kind not null,
  month date not null check (month = date_trunc('month', month)::date),
  paid_on date not null,
  reference_no text not null,
  note text,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint remittances_reference_no_length check (length(btrim(reference_no)) between 1 and 40),
  constraint remittances_one_per_month unique (agency, month)
);

alter table public.remittances enable row level security;
revoke all on public.remittances from anon;
revoke delete on public.remittances from authenticated;

create policy "view with payroll.view" on public.remittances for select to authenticated
  using ((select public.has_permission('payroll', 'view')));
create policy "add with payroll.edit" on public.remittances for insert to authenticated
  with check ((select public.has_permission('payroll', 'edit')));
create policy "change with payroll.edit" on public.remittances for update to authenticated
  using ((select public.has_permission('payroll', 'edit')));

-- The month's second cutoff must be approved or locked, so the list's total no
-- longer changes. The date paid is on or after the month's last day and not
-- after today in Manila. Stamps who changed it last.
create function public.remittance_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_day date := (new.month + interval '1 month - 1 day')::date;
begin
  if not exists (
    select 1 from public.cutoffs c
    where c.pay_month = new.month and c.half = 'month_end'
      and c.archived_at is null and c.status in ('approved', 'locked')
  ) then
    raise exception 'Record %''s remittance once its second cutoff is approved.', to_char(new.month, 'FMMonth')
      using errcode = '23514';
  end if;
  if new.paid_on < last_day then
    raise exception 'The date paid can''t be before %, %.', public.month_day(last_day), extract(year from last_day)
      using errcode = '23514';
  end if;
  if new.paid_on > (now() at time zone 'Asia/Manila')::date then
    raise exception 'The date paid can''t be in the future.'
      using errcode = '23514';
  end if;
  new.reference_no := btrim(new.reference_no);
  new.note := nullif(btrim(new.note), '');
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

create trigger remittances_rules before insert or update on public.remittances
  for each row execute function public.remittance_rules();
