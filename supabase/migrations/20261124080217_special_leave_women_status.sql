-- Special leave for women (PAY-27, RA 9710 Sec. 18). On its own: a new enum
-- value can't be used in the migration that adds it.
alter type public.attendance_status add value 'special_leave_women';
