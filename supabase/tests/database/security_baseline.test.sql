-- Security baseline: catalog-wide rules every migration must keep (ADR 0001).
-- Run with:  npx supabase test db
begin;
select plan(11);

select is_empty(
  $$select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity$$,
  'every table has RLS on'
);

select is_empty(
  $$select table_name, privilege_type from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC')$$,
  'nobody reads or writes a table without signing in'
);

select is_empty(
  $$select p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')$$,
  'nobody calls a function without signing in'
);

-- TRUNCATE skips RLS and the delete guards.
select is_empty(
  $$select table_name, privilege_type from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')$$,
  'signed-in users hold no truncate, references or trigger grant'
);

select is_empty(
  $$select p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and not exists (select from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')$$,
  'every security definer function sets search_path'
);

-- A security definer function reads past RLS, so one a signed-in user can call must
-- check access itself. Each one here was read on 2026-12-14 (security week ticket 02).
-- name_new_key, set_own_password and start_fresh_tap (ADR 0012) were read on 2026-12-19.
-- Add a new one only after reading it; drop one from the list when it goes.
select set_eq(
  $$select distinct p.proname::text from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('authenticated', p.oid, 'execute')$$,
  array['admin_names', 'archived_accounts_in_use', 'audit_two_factor_reset', 'current_cutoff_calendar', 'cutoff_open_for',
    'decide_cash_advance', 'decide_day_overtime', 'decide_day_request', 'decide_time_request',
    'delete_employee', 'employer_letterhead', 'fixed_pay_on', 'has_permission', 'inventory_archive_item', 'inventory_cancel_movement',
    'inventory_change_movement', 'inventory_decide_count', 'inventory_delete_item', 'inventory_employees',
    'inventory_record_issue', 'inventory_record_receipt', 'inventory_record_return', 'inventory_record_write_off',
    'inventory_report_lines', 'inventory_restore_item', 'inventory_save_count', 'inventory_save_year_end_list',
    'inventory_send_year_end_count', 'inventory_set_opening_cost', 'inventory_set_reorder', 'inventory_stock_card',
    'inventory_stock_card_changes', 'is_admin_employee', 'is_super_admin', 'itinerary_busy', 'itinerary_choices',
    'itinerary_employer', 'itinerary_list', 'itinerary_office_place', 'itinerary_save', 'itinerary_set_archived', 'leave_balances',
    'maintenance_change_photo', 'maintenance_close_report', 'maintenance_correct_checklist', 'maintenance_report',
    'maintenance_save_equipment', 'maintenance_save_receipts', 'maintenance_save_service', 'maintenance_set_state',
    'maternity_periods_between', 'my_account', 'my_permissions', 'name_new_key', 'next_department_colour', 'next_employee_no',
    'own_employee_id', 'pay_day_off_reason', 'payslip_signatories', 'set_own_password', 'sign_in_setup', 'start_fresh_tap',
    'statutory_leave_open'],
  'every callable security definer function has been read'
);

-- Postgres doesn't check execute when a trigger fires, so nobody needs to call one.
select is_empty(
  $$select p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype
      and has_function_privilege('authenticated', p.oid, 'execute')$$,
  'signed-in users can''t call a trigger function'
);

select set_config('request.jwt.claims', json_build_object(
  'sub', (select a.user_id from public.admin_accounts a join public.roles r on r.id = a.role_id
          where r.is_super_admin and a.archived_at is null limit 1),
  'role', 'authenticated', 'aal', 'aal2')::text, true);
set local role authenticated;
select throws_ok(
  $$update public.roles set is_super_admin = true where name = 'Admin'$$,
  '42501', 'Only one Super Admin role can exist.',
  'a trigger still fires for a signed-in user'
);
reset role;

-- Delete is revoked everywhere but the REC-1 list.
select set_eq(
  $$select table_name::text from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated' and privilege_type = 'DELETE'$$,
  array['departments', 'role_permissions', 'roles'],
  'signed-in users delete only roles, role permissions and departments'
);

select is_empty(
  $$select id from storage.buckets
    where public or file_size_limit is null or coalesce(cardinality(allowed_mime_types), 0) = 0$$,
  'every bucket is private, with a size limit and a file type list'
);

select is_empty(
  $$select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
      and not coalesce((select option_value::boolean from pg_options_to_table(c.reloptions)
                        where option_name = 'security_invoker'), false)$$,
  'every view reads through the caller''s RLS'
);

select * from finish();
rollback;
