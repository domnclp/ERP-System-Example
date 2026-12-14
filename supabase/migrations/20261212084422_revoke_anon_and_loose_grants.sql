-- Close grants nobody needs (security check, 2026-12-12). Only signed-in admins use the
-- Data API, so the anon role and PUBLIC get nothing, and no client role may truncate.

-- Tables and sequences: anon held SELECT on terminal_punches; signed-in users held
-- TRUNCATE (which skips RLS and the delete guards), REFERENCES and TRIGGER.
revoke all on all tables in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- Functions: every new function was callable without signing in until a migration
-- revoked it by name, and 17 were missed.
revoke execute on all functions in schema public from anon, public;

-- Helpers that read past RLS for triggers only. rate_on returned an employee's
-- daily rate to any caller who knew the employee's id.
revoke execute on function
  public.rate_on(uuid, date),
  public.minimum_wage_on(date),
  public.contribution_version_user(public.contribution_kind, date, uuid),
  public.withholding_version_user(public.withholding_kind, date, uuid)
from authenticated;

-- New tables and sequences start closed to anon. A new function is still callable through
-- PUBLIC (that default can't be changed per schema, and the tests' pg_temp helpers need
-- it), so each migration revokes it by name; security_baseline.test.sql fails if one forgets.
alter default privileges for role postgres in schema public revoke execute on functions from anon;
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke truncate, references, trigger on tables from authenticated;
