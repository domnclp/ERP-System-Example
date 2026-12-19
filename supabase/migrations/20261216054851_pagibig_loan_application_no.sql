-- PAY-4: a Pag-IBIG government loan's optional application number, from
-- Pag-IBIG's loan approval. It prints on the STLRF (PAY-21). Trimmed, 1 to 20
-- characters; blank is null. SSS loans have none. It sits on government_loans
-- under the table's existing RLS and audit trigger.

alter table public.government_loans
  add column application_no text
    constraint government_loans_application_no_length check (application_no = btrim(application_no) and length(application_no) between 1 and 20),
  add constraint government_loans_application_no_pagibig check (application_no is null or kind in ('pagibig_multi_purpose', 'pagibig_calamity'));
