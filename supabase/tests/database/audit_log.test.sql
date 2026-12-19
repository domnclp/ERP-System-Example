-- The audit log (REC-4): filled by triggers, read with Audit View, changed by nobody.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(20);

create function pg_temp.act_as(p_email text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', (select id from auth.users where email = p_email), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

-- The newest entry this test made for a table.
create function pg_temp.last_entry(p_table text) returns public.audit_log
language sql security definer as $$
  select * from public.audit_log where table_name = p_table order by id desc limit 1;
$$;

update public.admin_accounts set archived_at = null where email in ('admin-test@example.test', 'super-admin-test@example.test');

create temp table clerk as select id from auth.users where email = 'admin-test@example.test';
grant select on clerk to authenticated;

-- sign_in_tries is the server's own count of wrong passwords and codes (ACC-2): no admin can
-- change it, and anyone could fill the audit log with wrong tries.
select is_empty(
  $$select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      -- fresh_taps holds no record: only start_fresh_tap() clears an admin's own old rows.
      and c.relname not in ('audit_log', 'itinerary_people', 'itinerary_stops', 'fresh_taps', 'sign_in_tries')
      and not exists (select from pg_trigger t where t.tgrelid = c.oid and t.tgname = c.relname || '_audit' and t.tgtype & 8 = 8)$$,
  'every table logs its deletes; a new one needs the trigger'
);

set local role anon;
select throws_ok($$ select count(*) from public.audit_log $$, '42501', null, 'signed-out visitors cannot read the log');
reset role;

insert into public.employees (id, first_name, last_name, department_id, job_designation_id, hire_date, employment_type)
select '00000000-0000-4000-a000-00000000a001', 'Audit', 'Person', j.department_id, j.id, '2046-01-05', 'regular'
  from public.job_designations j where j.archived_at is null limit 1;
insert into public.employee_rates (employee_id, daily_rate, effective_date) values ('00000000-0000-4000-a000-00000000a001', 700, '2046-01-05');

select pg_temp.act_as('super-admin-test@example.test');
update public.employees set first_name = 'Audited' where id = '00000000-0000-4000-a000-00000000a001';
select results_eq(
  $$select action, subject, old ->> 'first_name', new ->> 'first_name', source, actor_name is not null
    from pg_temp.last_entry('employees')$$,
  $$values ('update', 'Audited Person', 'Audit', 'Audited', 'app', true)$$,
  'a change keeps the old and new value, the admin and the source');
select is((select array_agg(k) from jsonb_object_keys((pg_temp.last_entry('employees')).new) k), array['first_name'],
  'an update keeps only the changed columns');
update public.employees set first_name = 'Audited' where id = '00000000-0000-4000-a000-00000000a001';
select is((select count(*)::int from public.audit_log where table_name = 'employees' and record_id = '00000000-0000-4000-a000-00000000a001'),
  2, 'saving with nothing changed adds no entry');

insert into public.employee_rates (employee_id, daily_rate, effective_date) values ('00000000-0000-4000-a000-00000000a001', 800, '2046-06-01');
select results_eq(
  $$select subject, (old ->> 'daily_rate')::numeric, (new ->> 'daily_rate')::numeric, new ->> 'employee_id' from pg_temp.last_entry('employee_rates')$$,
  $$values ('Audited Person', 700::numeric, 800::numeric, 'Audited Person')$$,
  'a new rate shows the rate before it, and names the employee');

insert into public.employee_private (employee_id, tin) values ('00000000-0000-4000-a000-00000000a001', '123-456-789-000');
select is((pg_temp.last_entry('employee_private')).record_id, '00000000-0000-4000-a000-00000000a001',
  'a record keyed by its employee keeps that id');
select throws_ok($$ update public.admin_accounts set delete_requested_by = (select id from clerk) where email = 'admin-test@example.test' $$,
  '42501', null, 'nobody names someone else as asking for a delete');

select throws_ok($$ update public.audit_log set actor_name = 'Nobody' $$, '42501', null, 'the Super Admin cannot change the log');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'the Super Admin cannot delete from it');
select lives_ok($$ select public.audit_two_factor_reset((select id from clerk)) $$,
  'the Super Admin records a 2FA reset');
reset role;

select pg_temp.act_as('admin-test@example.test');
select is((select count(*)::int from public.audit_log), 0, 'an admin without Audit View reads nothing');
select throws_ok($$ select public.audit_two_factor_reset(auth.uid()) $$, '42501', null, 'no one else records a 2FA reset');
reset role;
select set_config('request.jwt.claims', '', true);

-- Refused for the owner too, and for the secret key.
select throws_ok($$ update public.audit_log set actor_name = 'Nobody' $$, '42501', 'The audit log can''t be changed.', 'the owner cannot change it');
select throws_ok($$ delete from public.audit_log $$, '42501', 'The audit log can''t be changed.', 'the owner cannot delete it');
select throws_ok($$ truncate public.audit_log $$, '42501', 'The audit log can''t be changed.', 'nor truncate it');

select set_config('request.jwt.claims', '{"role": "service_role"}', true);
set local role service_role;
select throws_ok($$ insert into public.audit_log (table_name, action, source) values ('roles', 'insert', 'app') $$,
  '42501', null, 'the secret key cannot write an entry');
update public.employees set last_name = 'Trusted' where id = '00000000-0000-4000-a000-00000000a001';
reset role;
select is((pg_temp.last_entry('employees')).source, 'server', 'a change with the secret key is logged, with its source');
select set_config('request.jwt.claims', '', true);

-- Auth removes an unused account's row itself (REC-1).
insert into auth.users (id, email) values ('00000000-0000-4000-a000-00000000a002', 'gone@example.test');
insert into public.admin_accounts (user_id, email, display_name, role_id, archived_at, delete_requested_by)
values ('00000000-0000-4000-a000-00000000a002', 'gone@example.test', 'Gone Admin',
  (select id from public.roles where is_super_admin), now(),
  (select id from auth.users where email = 'super-admin-test@example.test'));
insert into public.permission_grants (user_id, module, action) values ('00000000-0000-4000-a000-00000000a002', 'payroll', 'view');
insert into public.admin_preferences (user_id, theme) values ('00000000-0000-4000-a000-00000000a002', 'dark');
delete from auth.users where id = '00000000-0000-4000-a000-00000000a002';
select results_eq(
  $$select action, subject, source, actor_id = (select id from auth.users where email = 'super-admin-test@example.test')
    from pg_temp.last_entry('admin_accounts')$$,
  $$values ('delete', 'Gone Admin', 'server', true)$$,
  'deleting an account names the admin who asked');
select results_eq(
  $$select e.table_name, e.action, e.subject, e.source, e.actor_id = (select id from auth.users where email = 'super-admin-test@example.test')
    from unnest(array['admin_preferences', 'permission_grants']) t, pg_temp.last_entry(t) e$$,
  $$values ('admin_preferences', 'delete', 'Gone Admin', 'server', true), ('permission_grants', 'delete', 'Gone Admin', 'server', true)$$,
  'its extra permissions and theme go under the same admin, by its name');

select * from finish();
rollback;
