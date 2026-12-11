-- The employee's contact number. Nullable in the database because employees
-- saved before it existed have none; the employee form requires it.
alter table public.employees
  add column contact_number text,
  add constraint employees_contact_number_length check (length(contact_number) between 7 and 20);
