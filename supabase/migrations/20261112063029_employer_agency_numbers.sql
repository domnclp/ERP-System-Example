-- The Employer's own SSS, PhilHealth and Pag-IBIG numbers, printed on the
-- remittance lists (PAY-10). Optional; digits with dashes as the agency gives them.
alter table public.employer
  add column sss_no text check (sss_no ~ '^\d[\d-]{0,18}\d$'),
  add column philhealth_no text check (philhealth_no ~ '^\d[\d-]{0,18}\d$'),
  add column pagibig_no text check (pagibig_no ~ '^\d[\d-]{0,18}\d$');
