-- REC-5: an optional name extension (Jr., Sr., III) that tells relatives
-- apart. The agencies' forms ask for it. Trimmed, 1 to 10 characters; blank is
-- null. It sits on employees under the table's existing RLS and audit trigger.

alter table public.employees
  add column name_extension text
    constraint employees_name_extension check (name_extension = btrim(name_extension) and length(name_extension) between 1 and 10);
