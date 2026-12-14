-- Remittances (PAY-21): access, the second-cutoff rule, the date and reference
-- checks, one per agency and month, who changed it last, that a record stays
-- on its agency and month, and that its second cutoff can't go back. BIR's
-- Monthly withholding return (BIR 1601-C) filing follows the same rules.
-- Run with:  npx supabase test db
begin;
select plan(31);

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

-- 2020's second cutoffs, made without their triggers: March open, April in
-- review, May approved. January has none.
set local session_replication_role = replica;
insert into public.cutoffs (period_start, period_end, pay_day, status, pay_month, half) values
  ('2020-03-16', '2020-03-31', '2020-04-03', 'open', '2020-03-01', 'month_end'),
  ('2020-04-16', '2020-04-30', '2020-05-04', 'in_review', '2020-04-01', 'month_end'),
  ('2020-05-16', '2020-05-31', '2020-06-03', 'approved', '2020-05-01', 'month_end');
set local session_replication_role = origin;

set local role anon;
select throws_ok($$ select count(*) from public.remittances $$, '42501', null, 'signed-out visitors cannot read remittances');
reset role;

select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('sss', '2020-01-01', '2020-02-10', 'PRN-1') $$,
  '23514', null, 'a month with no second cutoff is refused');
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('sss', '2020-03-01', '2020-04-10', 'PRN-1') $$,
  '23514', null, 'a month whose second cutoff is open is refused');
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('sss', '2020-04-01', '2020-05-10', 'PRN-1') $$,
  '23514', null, 'a month whose second cutoff is in review is refused');
select lives_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no, note) values ('sss', '2020-05-01', '2020-06-10', '  PRN-1  ', '  ') $$,
  'Payroll Edit records a month whose second cutoff is approved');
select is(
  (select row(reference_no, note, updated_by)::text from public.remittances where month = '2020-05-01'),
  row('PRN-1', null::text, auth.uid())::text,
  'the reference number is trimmed, an empty note is none, and who recorded it is saved');
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('sss', '2020-05-01', '2020-06-11', 'PRN-2') $$,
  '23505', null, 'one remittance per agency and month');
select lives_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('pagibig', '2020-05-01', '2020-05-31', 'OR-9') $$,
  'another agency for the same month, paid on the month''s last day');
select throws_ok(
  $$ update public.remittances set paid_on = '2020-05-30' where agency = 'sss' and month = '2020-05-01' $$,
  '23514', null, 'a date paid before the month''s last day is refused');
select throws_ok(
  $$ update public.remittances set paid_on = (now() at time zone 'Asia/Manila')::date + 1 where agency = 'sss' and month = '2020-05-01' $$,
  '23514', null, 'a date paid in the future is refused');
select throws_ok(
  $$ update public.remittances set reference_no = '   ' where agency = 'sss' and month = '2020-05-01' $$,
  '23514', null, 'an empty reference number is refused');
select throws_ok(
  $$ update public.remittances set reference_no = repeat('9', 41) where agency = 'sss' and month = '2020-05-01' $$,
  '23514', null, 'a reference number over 40 characters is refused');
select throws_ok($$ delete from public.remittances $$, '42501', null, 'nobody can delete a remittance');
-- BIR's filing, on the same rules.
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('bir', '2020-04-01', '2020-05-10', 'BIR-1') $$,
  '23514', 'Record April''s filing once its second cutoff is approved.', 'a BIR filing waits for the second cutoff''s approval');
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('bir', '2020-05-01', '2020-05-30', 'BIR-1') $$,
  '23514', 'The date filed can''t be before May 31, 2020.', 'a date filed before the month''s last day is refused');
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('bir', '2020-05-01', (now() at time zone 'Asia/Manila')::date + 1, 'BIR-1') $$,
  '23514', null, 'a date filed in the future is refused');
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('bir', '2020-05-01', '2020-06-10', repeat('9', 41)) $$,
  '23514', null, 'a BIR reference number over 40 characters is refused');
select lives_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no, note) values ('bir', '2020-05-01', '2020-06-10', 'BIR-1', 'eFPS') $$,
  'Payroll Edit records May''s BIR filing');
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('bir', '2020-05-01', '2020-06-11', 'BIR-2') $$,
  '23505', null, 'one BIR filing per month');
select lives_ok(
  $$ update public.remittances set reference_no = 'BIR-10' where agency = 'bir' and month = '2020-05-01' $$,
  'a BIR filing can be changed');
select throws_ok($$ delete from public.remittances where agency = 'bir' $$, '42501', null, 'nobody can delete a BIR filing');
reset role;

select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok(
  $$ update public.remittances set reference_no = 'PRN-10' where agency = 'sss' and month = '2020-05-01' $$,
  'a recorded remittance can be changed');
select is(
  (select updated_by from public.remittances where agency = 'sss' and month = '2020-05-01'),
  auth.uid(),
  'who changed it last is saved');
select throws_ok(
  $$ update public.remittances set agency = 'philhealth' where agency = 'sss' and month = '2020-05-01' $$,
  '23514', 'A remittance stays on its agency and month. Change its date paid, reference number or note.',
  'a remittance cannot move to another agency');
select throws_ok(
  $$ update public.remittances set created_at = now() - interval '1 year' where agency = 'sss' and month = '2020-05-01' $$,
  '23514', null, 'when a remittance was recorded cannot change');
select throws_ok(
  $$ update public.remittances set note = repeat('n', 301) where agency = 'sss' and month = '2020-05-01' $$,
  '23514', null, 'a note over 300 characters is refused');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review' where pay_month = '2020-05-01' and half = 'month_end' $$,
  '23514', 'May 2020''s remittance is recorded, so its second cutoff can''t go back. Correct it with an adjustment on a later cutoff.',
  'a second cutoff with a recorded remittance cannot be sent back');
reset role;
select set_config('request.jwt.claims', '', true);

-- A month with only a BIR filing still holds its second cutoff.
set local session_replication_role = replica;
insert into public.cutoffs (period_start, period_end, pay_day, status, pay_month, half) values
  ('2020-06-16', '2020-06-30', '2020-07-03', 'approved', '2020-06-01', 'month_end');
insert into public.remittances (agency, month, paid_on, reference_no) values ('bir', '2020-06-01', '2020-07-10', 'BIR-6');
set local session_replication_role = origin;
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review' where pay_month = '2020-06-01' and half = 'month_end' $$,
  '23514', 'June 2020''s BIR filing is recorded, so its second cutoff can''t go back. Correct it with an adjustment on a later cutoff.',
  'a second cutoff with a BIR filing cannot be sent back');
reset role;
select set_config('request.jwt.claims', '', true);

-- The Admin test account with Payroll View only.
update public.roles set archived_at = now() where lower(name) = 'payroll viewer';
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000096', 'Payroll Viewer');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000096', 'payroll', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000096' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*)::int from public.remittances where month = '2020-05-01'), 3, 'Payroll View reads remittances and BIR filings');
select throws_ok(
  $$ insert into public.remittances (agency, month, paid_on, reference_no) values ('philhealth', '2020-05-01', '2020-06-10', 'OR-1') $$,
  '42501', null, 'Payroll View cannot record a remittance');
update public.remittances set reference_no = 'CHANGED' where agency = 'sss' and month = '2020-05-01';
select is(
  (select reference_no from public.remittances where agency = 'sss' and month = '2020-05-01'),
  'PRN-10', 'Payroll View cannot change a remittance');
reset role;

select * from finish();
rollback;
