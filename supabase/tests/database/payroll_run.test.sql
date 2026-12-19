-- The payroll run (payroll phase 5): status steps, saved payslips, adjustments.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(38);

create function pg_temp.act_as(p_email text, p_aal text) returns void
language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object(
      'sub', (select id from auth.users where email = p_email),
      'role', 'authenticated',
      'aal', p_aal
    )::text,
    true
  );
  set local role authenticated;
end;
$$;

update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000001', '2031-01-01', '2031-01-15', '2031-01-15'),
  ('00000000-0000-4000-f000-000000000002', '2031-01-16', '2031-01-31', '2031-01-31');

-- The Admin (Payroll Edit, no Approve) sends a cutoff for review and back.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000001' $$,
  '42501', null, 'a cutoff can''t skip review');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000002' $$,
  '23514', 'Approve Jan 1–15 first. This is the second cutoff, so its SSS, PhilHealth and Pag-IBIG use that cutoff''s pay too.',
  'the second cutoff waits while the first half is open');
select lives_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000001' $$,
  'Admin sends a cutoff for review');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status) values ('00000000-0000-4000-d000-000000000008', '2031-01-02', 'absent') $$,
  '42501', null, 'attendance is read-only in review');
select throws_ok(
  $$ update public.cutoffs set status = 'open' where id = '00000000-0000-4000-f000-000000000001' $$,
  '23514', 'Say why the cutoff is going back.', 'going back needs a reason');
select throws_ok(
  $$ insert into public.payslips (cutoff_id, employee_id, lines, gross, net) values ('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-d000-000000000008', '{}', 100, 90) $$,
  '42501', null, 'Admin cannot save payslips (Approve only)');
select throws_ok(
  $$ update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000001' $$,
  '42501', null, 'Admin cannot approve');
select throws_ok(
  $$ select public.approve_cutoff('00000000-0000-4000-f000-000000000001', '[]', auth.uid()) $$,
  '42501', null, 'only the server calls the approval function');
reset role;

-- The Super Admin approves through the server, which saves the payslips and
-- the status together (security week ticket 09).
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000001' $$,
  '23514', 'Save the payslips before approving.', 'approving needs saved payslips');
select throws_ok(
  $$ insert into public.payslips (cutoff_id, employee_id, lines, gross, net) values ('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-d000-000000000008', '{"v":1}', 8540, 7686) $$,
  '42501', null, 'even the Super Admin can''t save payslips directly');
reset role;
-- A snapshot already saved, as trusted code, then the server's calls.
select set_config('request.jwt.claims', '', true);
insert into public.payslips (cutoff_id, employee_id, lines, gross, net) values ('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-d000-000000000008', '{"v":1}', 8540, 7686);
select set_config('test.super_admin', (select id from auth.users where email = 'super-admin-test@example.test')::text, true);
set local role service_role;
select throws_ok(
  $$ select public.approve_cutoff('00000000-0000-4000-f000-000000000001', '[]', current_setting('test.super_admin')::uuid) $$,
  '23514', 'Save the payslips before approving.', 'an empty batch rolls back when approval fails');
select is(
  (select count(*) from public.payslips where cutoff_id = '00000000-0000-4000-f000-000000000001' and archived_at is null),
  1::bigint, 'a failed approval leaves the original snapshot active');
select lives_ok(
  $$ select public.approve_cutoff('00000000-0000-4000-f000-000000000001',
       '[{"employee_id":"00000000-0000-4000-d000-000000000008","lines":{"v":1},"gross":"8540.00","net":"7686.00"}]',
       current_setting('test.super_admin')::uuid) $$,
  'retry saves a replacement batch and approves');
select is(
  (select status::text from public.cutoffs where id = '00000000-0000-4000-f000-000000000001'),
  'approved', 'the batch and cutoff status are saved together');
select throws_ok(
  $$ select public.approve_cutoff('00000000-0000-4000-f000-000000000001', '[]', current_setting('test.super_admin')::uuid) $$,
  '23514', 'Only a cutoff in review can be approved.', 'a second approval cannot replace the approved batch');
reset role;
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok(
  $$ update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000002' $$,
  'the second cutoff can go for review once the first half is approved');
select throws_ok(
  $$ update public.payslips set net = 1 where cutoff_id = '00000000-0000-4000-f000-000000000001' $$,
  '42501', null, 'a saved payslip can''t be changed');
-- The second cutoff goes back first: it used this cutoff's pay.
update public.cutoffs set status = 'open', status_note = 'Waiting on Jan 1–15' where id = '00000000-0000-4000-f000-000000000002';
select lives_ok(
  $$ update public.cutoffs set status = 'in_review', status_note = 'Rate was wrong' where id = '00000000-0000-4000-f000-000000000001' $$,
  'approval can be undone with a reason');
select is(
  (select count(*) from public.payslips where cutoff_id = '00000000-0000-4000-f000-000000000001' and archived_at is null),
  0::bigint, 'undoing approval sets the saved payslips aside');
reset role;
set local role service_role;
select public.approve_cutoff('00000000-0000-4000-f000-000000000001',
  '[{"employee_id":"00000000-0000-4000-d000-000000000008","lines":{"v":1},"gross":"8540.00","net":"7686.00"}]',
  current_setting('test.super_admin')::uuid);
reset role;
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok(
  $$ update public.cutoffs set status = 'locked' where id = '00000000-0000-4000-f000-000000000001' $$,
  'Super Admin locks');
select throws_ok(
  $$ update public.cutoffs set status = 'approved', status_note = 'oops' where id = '00000000-0000-4000-f000-000000000001' $$,
  '42501', null, 'a locked cutoff never changes');
select is(
  (select count(*) from public.cutoff_events where cutoff_id = '00000000-0000-4000-f000-000000000001'),
  5::bigint, 'every move is recorded');
reset role;

-- Corrections go on an open cutoff, never a locked one.
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason) values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-f000-000000000001', 500, 'x') $$,
  '42501', 'Adjustments go on an open cutoff.', 'no adjustment on a locked cutoff');
reset role;

-- Paid payroll stays put (20261029035930_payroll_history_guards.sql).
-- February: the first half approved, the second half in review. March 1–15
-- open with an adjustment for AEP-2022-001. Set up as trusted code, signed out.
select set_config('request.jwt.claims', '', true);
update public.employees set archived_at = null where id = '00000000-0000-4000-d000-000000000008';
insert into public.cutoffs (id, period_start, period_end, pay_day, pay_month, half) values
  ('00000000-0000-4000-f000-000000000003', '2031-02-01', '2031-02-14', '2031-02-14', '2031-02-01', 'first'),
  ('00000000-0000-4000-f000-000000000004', '2031-02-15', '2031-02-28', '2031-02-28', '2031-02-01', 'month_end'),
  ('00000000-0000-4000-f000-000000000005', '2031-03-03', '2031-03-14', '2031-03-14', '2031-03-01', 'first');
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000003';
insert into public.payslips (cutoff_id, employee_id, lines, gross, net) values ('00000000-0000-4000-f000-000000000003', '00000000-0000-4000-d000-000000000008', '{"v":1}', 8540, 7686);
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000003';
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000004';
insert into public.adjustments (employee_id, cutoff_id, amount, reason) values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-f000-000000000005', 500, 'Missed day');

select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.cutoffs set archived_at = now() where id = '00000000-0000-4000-f000-000000000001' $$,
  '42501', 'Only an open cutoff can be removed.', 'a locked cutoff can''t be removed');
select throws_ok(
  $$ update public.payslips set archived_at = now() where cutoff_id = '00000000-0000-4000-f000-000000000001' and archived_at is null $$,
  '42501', null, 'a locked cutoff''s payslips can''t be set aside');
select throws_ok(
  $$ update public.cutoffs set status = 'open', status_note = 'Missed overtime' where id = '00000000-0000-4000-f000-000000000003' $$,
  '23514', 'Feb 15–28 is the second cutoff and is past Open, and its SSS, PhilHealth and Pag-IBIG use this cutoff''s pay. Send it back first.',
  'an earlier cutoff can''t go back while the second one is past Open');
select throws_ok(
  $$ update public.cutoffs set archived_at = now() where id = '00000000-0000-4000-f000-000000000005' $$,
  '23514', null, 'a cutoff with an adjustment can''t be removed');
select throws_ok(
  $$ update public.employees set archived_at = now() where id = '00000000-0000-4000-d000-000000000008' $$,
  '23514', null, 'an employee with pay in an open cutoff can''t be archived');
reset role;

-- Payroll View alone still reads the employees every payroll screen joins to.
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000099', 'Payroll viewer');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000099', 'payroll', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000099' where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select ok((select count(*) from public.employees) > 0 and (select count(*) from public.departments) > 0,
  'Payroll View can read employees and departments');
reset role;

-- Payroll Approve without Payroll Edit takes a cutoff through every step
-- (PAY-19), and changes nothing else on it. Each move's status is read back,
-- since a row the policy hides is skipped without an error.
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000099', 'payroll', 'approve');
select set_config('test.approver', (select id from auth.users where email = 'admin-test@example.test')::text, true);
select pg_temp.act_as('admin-test@example.test', 'aal2');
select ok(not public.has_permission('payroll', 'edit'), 'the approver has no Payroll Edit');
select throws_ok(
  $$ update public.cutoffs set pay_day = '2031-03-17' where id = '00000000-0000-4000-f000-000000000005' $$,
  '42501', 'You don''t have permission to edit this.', 'an approver can''t change a cutoff''s dates');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review', created_at = '2031-03-01' where id = '00000000-0000-4000-f000-000000000005' $$,
  '42501', 'You don''t have permission to edit this.', 'nor change anything else along with the status');
select throws_ok(
  $$ update public.cutoffs set archived_at = now() where id = '00000000-0000-4000-f000-000000000005' $$,
  '42501', 'You don''t have permission to archive this.', 'nor archive the cutoff');
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000005';
select is((select status::text from public.cutoffs where id = '00000000-0000-4000-f000-000000000005'),
  'in_review', 'an approver sends a cutoff for review');
update public.cutoffs set status = 'open', status_note = 'Missed day' where id = '00000000-0000-4000-f000-000000000005';
select is((select status::text from public.cutoffs where id = '00000000-0000-4000-f000-000000000005'),
  'open', 'an approver sends it back to Open');
update public.cutoffs set status = 'in_review', status_note = null where id = '00000000-0000-4000-f000-000000000005';
reset role;
select set_config('request.jwt.claims', '', true);
set local role service_role;
select public.approve_cutoff('00000000-0000-4000-f000-000000000005',
  '[{"employee_id":"00000000-0000-4000-d000-000000000008","lines":{"v":1},"gross":"8540.00","net":"7686.00"}]',
  current_setting('test.approver')::uuid);
reset role;
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select status::text from public.cutoffs where id = '00000000-0000-4000-f000-000000000005'),
  'approved', 'an approver approves it through the server');
update public.cutoffs set status = 'locked' where id = '00000000-0000-4000-f000-000000000005';
select is((select status::text from public.cutoffs where id = '00000000-0000-4000-f000-000000000005'),
  'locked', 'an approver locks it');
select is(
  (select count(*) from public.cutoff_events where cutoff_id = '00000000-0000-4000-f000-000000000005' and actor = current_setting('test.approver')::uuid),
  5::bigint, 'each of the approver''s moves is recorded under their name');
reset role;

select * from finish();
rollback;
