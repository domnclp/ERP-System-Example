-- REC-5: the employee's ZIP code and RDO code, for boxes 5 and 6A of the BIR
-- 2316 (PAY-21). The same shapes as the Employer's (PAY-25). The ZIP code is
-- required on the form but nullable here: an employee saved before it gets one
-- at their next edit. They sit with the home address and TIN, under the same RLS.

alter table public.employee_private
  add column zip_code text check (zip_code ~ '^\d{4}$'),
  add column rdo_code text check (rdo_code ~ '^\d{1,3}$');
