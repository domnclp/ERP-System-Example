-- The employer's authorized signer printed on each Certificate of Compensation
-- (BIR 2316) under the signature line (PAY-21). The signature itself stays
-- blank. The Employer's policies already let Payroll View read it and only
-- the Super Admin change it; nobody inserts or deletes the row.
alter table public.employer
  add column certificate_signer_name text check (char_length(certificate_signer_name) <= 100),
  add column certificate_signer_title text check (char_length(certificate_signer_title) <= 100);
