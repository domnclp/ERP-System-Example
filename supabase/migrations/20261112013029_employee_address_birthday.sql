-- An employee's home address and birthday, both optional (REC-5).
alter table public.employees
  add column home_address text,
  add column birth_date date;
