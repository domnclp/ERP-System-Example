-- REC-3: cutoff exports and payslip PDFs are recorded in the download log, with
-- their cutoff (and the employee, for one payslip). Their period is the cutoff's
-- first day. The checks compare text because a new enum value can't be used in
-- the transaction that adds it.

alter type public.report_kind add value 'payslips';
alter type public.report_kind add value 'payslip';
alter type public.report_kind add value 'register';
alter type public.report_kind add value 'register_csv';
alter type public.report_kind add value 'payout';

-- No foreign key on the employee: a logged download mustn't stop an unused
-- employee being deleted (REC-1).
alter table public.report_downloads
  add column cutoff_id uuid references public.cutoffs (id),
  add column employee_id uuid,
  drop constraint report_downloads_check,
  add constraint report_downloads_cutoff check (
    (report::text in ('payslips', 'payslip', 'register', 'register_csv', 'payout')) = (cutoff_id is not null)
  ),
  add constraint report_downloads_employee check ((report::text = 'payslip') = (employee_id is not null)),
  add constraint report_downloads_period_start check (
    cutoff_id is not null or (
      period = date_trunc('month', period)::date
      and (report::text in ('sss', 'philhealth', 'pagibig', 'bir_1601c') or extract(month from period) = 1)
    )
  );

grant insert (cutoff_id, employee_id) on public.report_downloads to authenticated;
