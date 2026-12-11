-- Solo parent leave (PAY-27, RA 11861). On its own: a new enum value can't be
-- used in the migration that adds it.
alter type public.attendance_status add value 'solo_parent_leave';
