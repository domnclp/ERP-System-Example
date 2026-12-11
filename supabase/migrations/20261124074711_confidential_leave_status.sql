-- Confidential leave (PAY-27, RA 9262 Sec. 43). Stored as vawc_leave and shown
-- only as "Confidential leave" (RA 9262 Sec. 44). On its own: a new enum value
-- can't be used in the migration that adds it.
alter type public.attendance_status add value 'vawc_leave';
