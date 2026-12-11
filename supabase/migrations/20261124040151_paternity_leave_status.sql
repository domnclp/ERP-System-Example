-- Paternity leave, the first statutory leave kind (PAY-27, RA 8187). On its
-- own: a new enum value can't be used in the migration that adds it.
alter type public.attendance_status add value 'paternity_leave';
