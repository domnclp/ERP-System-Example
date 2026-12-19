-- Payroll guards (security week ticket 09): only the server approves payroll,
-- with the payslips it worked out, and a used minimum wage can't change (PAY-24).
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(20);

create function pg_temp.act_as(p_email text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', (select id from auth.users where email = p_email), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

create function pg_temp.as_server() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  set local role service_role;
end;
$$;

create function pg_temp.approve(p_id uuid) returns void language plpgsql as $$
begin
  update public.cutoffs set status = 'in_review', status_note = null where id = p_id;
  insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
    values (p_id, '00000000-0000-4000-d000-000000000008', '{"v":1}', 8540, 7686);
  update public.cutoffs set status = 'approved' where id = p_id;
end;
$$;

-- Set up as trusted code, signed out.
select set_config('test.super_admin', (select id from auth.users where email = 'super-admin-test@example.test')::text, true);
select set_config('test.admin', (select id from auth.users where email = 'admin-test@example.test')::text, true);
update public.admin_accounts set archived_at = null where email in ('admin-test@example.test', 'super-admin-test@example.test');
update public.employees set archived_at = null where id = '00000000-0000-4000-d000-000000000008';
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000a01', '2045-03-01', '2045-03-15', '2045-03-15'),
  ('00000000-0000-4000-f000-000000000a02', '2046-01-01', '2046-01-15', '2046-01-15'),
  ('00000000-0000-4000-f000-000000000a03', '2046-01-16', '2046-01-31', '2046-01-31'),
  ('00000000-0000-4000-f000-000000000a04', '2046-02-01', '2046-02-15', '2046-02-15');
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000a01';
-- Low enough that no regular is below them, so the cutoffs can go for review.
insert into public.minimum_wages (id, daily_rate, effective_date) values
  ('00000000-0000-4000-f000-000000000b01', 300, '2046-01-01'),
  ('00000000-0000-4000-f000-000000000b02', 305, '2046-01-20'),
  ('00000000-0000-4000-f000-000000000b03', 310, '2046-02-01');
select pg_temp.approve('00000000-0000-4000-f000-000000000a02');
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000a03';

-- 1. Approval: the browser can't send amounts.
select pg_temp.act_as('super-admin-test@example.test');
select throws_ok(
  $$ select public.approve_cutoff('00000000-0000-4000-f000-000000000a01',
       '[{"employee_id":"00000000-0000-4000-d000-000000000008","lines":{"v":1},"gross":"18000.00","net":"18000.00"}]',
       auth.uid()) $$,
  '42501', null, 'a Payroll Approve holder can''t call approve_cutoff directly');
select throws_ok(
  $$ insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
     values ('00000000-0000-4000-f000-000000000a01', '00000000-0000-4000-d000-000000000008', '{"v":1}', 18000, 18000) $$,
  '42501', null, 'a Payroll Approve holder can''t save payslips directly');
reset role;

select pg_temp.as_server();
select throws_ok(
  $$ select public.approve_cutoff('00000000-0000-4000-f000-000000000a01', '[]', current_setting('test.admin')::uuid) $$,
  '42501', 'Approving payroll needs Payroll Approve.', 'the server can''t approve for someone without Payroll Approve');
select throws_ok(
  $$ select public.approve_cutoff('00000000-0000-4000-f000-000000000a01', '[]', null) $$,
  '42501', 'Approving payroll needs Payroll Approve.', 'the server must name who approves');
select lives_ok(
  $$ select public.approve_cutoff('00000000-0000-4000-f000-000000000a01',
       '[{"employee_id":"00000000-0000-4000-d000-000000000008","lines":{"v":1},"gross":"8540.00","net":"7686.00"}]',
       current_setting('test.super_admin')::uuid) $$,
  'the server approves for a Payroll Approve holder');
select is(auth.uid(), null, 'approval puts the server''s own claims back');
reset role;
select set_config('request.jwt.claims', '', true);

select is(
  (select status::text from public.cutoffs where id = '00000000-0000-4000-f000-000000000a01'),
  'approved', 'the cutoff is approved');
select is(
  (select saved_by from public.payslips where cutoff_id = '00000000-0000-4000-f000-000000000a01' and archived_at is null),
  current_setting('test.super_admin')::uuid, 'the payslips name who approved');
select is(
  (select actor from public.cutoff_events where cutoff_id = '00000000-0000-4000-f000-000000000a01' and to_status = 'approved'),
  current_setting('test.super_admin')::uuid, 'the cutoff history names who approved');
select is(
  (select actor_id from public.audit_log where table_name = 'cutoffs' and record_id = '00000000-0000-4000-f000-000000000a01'
     and new ->> 'status' is not null order by id desc limit 1),
  current_setting('test.super_admin')::uuid, 'the audit log names who approved');
select pg_temp.act_as('super-admin-test@example.test');
select throws_ok(
  $$ update public.payslips set archived_at = now() where cutoff_id = '00000000-0000-4000-f000-000000000a01' $$,
  '42501', null, 'a signed-in admin can''t set saved payslips aside directly');
reset role;
select set_config('request.jwt.claims', '', true);

-- 2. A minimum wage in force on a cutoff in review, approved or locked can't
-- change. Jan 1–15 is approved, Jan 16–31 in review, Feb 1–15 open.

select pg_temp.act_as('admin-test@example.test');
select throws_ok(
  $$ update public.minimum_wages set daily_rate = 250 where id = '00000000-0000-4000-f000-000000000b01' $$,
  '23514', 'The cutoff ending Jan 15, 2046 used this minimum wage, so it can''t change. Add a new one from a later date instead.',
  'a minimum wage an approved cutoff used can''t change');
select throws_ok(
  $$ update public.minimum_wages set archived_at = now() where id = '00000000-0000-4000-f000-000000000b01' $$,
  '23514', null, 'a minimum wage an approved cutoff used can''t be archived');
select throws_ok(
  $$ update public.minimum_wages set effective_date = '2046-03-01' where id = '00000000-0000-4000-f000-000000000b01' $$,
  '23514', null, 'a used minimum wage can''t move');
select throws_ok(
  $$ update public.minimum_wages set daily_rate = 250 where id = '00000000-0000-4000-f000-000000000b02' $$,
  '23514', 'The cutoff ending Jan 31, 2046 used this minimum wage, so it can''t change. Add a new one from a later date instead.',
  'a minimum wage in force on a cutoff in review can''t change');
select lives_ok(
  $$ update public.minimum_wages set daily_rate = 315 where id = '00000000-0000-4000-f000-000000000b03' $$,
  'a minimum wage only an open cutoff uses can change');
select lives_ok(
  $$ update public.minimum_wages set archived_at = now() where id = '00000000-0000-4000-f000-000000000b03' $$,
  'a minimum wage only an open cutoff uses can be archived');
select lives_ok(
  $$ insert into public.minimum_wages (daily_rate, effective_date) values (320, '2046-02-01') $$,
  'a new minimum wage can still be added');
select throws_ok(
  $$ insert into public.minimum_wages (daily_rate, effective_date) values (250, '2046-01-25') $$,
  '23514', 'The cutoff ending Jan 31, 2046 is in review and would use this minimum wage. Send it back to Open first.',
  'a new minimum wage can''t land on a cutoff in review');
reset role;

-- Locked counts too.
select set_config('request.jwt.claims', '', true);
update public.cutoffs set status = 'locked' where id = '00000000-0000-4000-f000-000000000a02';
select pg_temp.act_as('admin-test@example.test');
select throws_ok(
  $$ update public.minimum_wages set daily_rate = 250 where id = '00000000-0000-4000-f000-000000000b01' $$,
  '23514', null, 'a minimum wage a locked cutoff used can''t change');
reset role;

select * from finish();
rollback;
