-- Maternity leave allocation (PAY-27, RA 11210 Sec. 6). On its own: a new enum
-- value can't be used in the migration that adds it.
alter type public.attendance_status add value 'maternity_leave_allocation';
