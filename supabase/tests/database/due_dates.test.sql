-- Due-date rules and moved months (PAY-21): the starting rules, who reads and
-- changes them, the checks, and that nothing is deleted.
-- Run with:  npx supabase test db
begin;
select plan(17);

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

update public.admin_accounts set archived_at = null where email in ('admin-test@example.test', 'super-admin-test@example.test');

select results_eq(
  $$ select agency::text, day, december_day from public.due_date_rules order by due_date_rules.agency $$,
  $$ values ('sss', null::smallint, null::smallint), ('philhealth', 15::smallint, null), ('pagibig', 7::smallint, null), ('bir', 10::smallint, 15::smallint) $$,
  'the rules start as SSS on the last day, PhilHealth on the 15th, Pag-IBIG on the 7th (Circular 499), BIR on the 10th and December''s on January 15');

set local role anon;
select throws_ok($$ select * from public.due_date_rules $$, '42501', null, 'signed-out visitors cannot read the rules');
select throws_ok($$ select * from public.moved_due_dates $$, '42501', null, 'signed-out visitors cannot read moved months');
reset role;

-- The Super Admin.
select pg_temp.act_as('super-admin-test@example.test', 'aal2');
select lives_ok($$ update public.due_date_rules set day = 20 where agency = 'philhealth' $$, 'the Super Admin changes a rule');
select lives_ok($$ update public.due_date_rules set day = null where agency = 'pagibig' $$, 'a rule can be the last day of the next month');
select throws_ok($$ update public.due_date_rules set day = 29 where agency = 'philhealth' $$, '23514', null, 'a rule''s day is 1 to 28');
select throws_ok($$ insert into public.due_date_rules (agency, day) values ('bir', 10) $$, '42501', null, 'nobody adds a rule');
select throws_ok($$ delete from public.due_date_rules $$, '42501', null, 'nobody deletes a rule');
select lives_ok(
  $$ insert into public.moved_due_dates (agency, month, due_on) values ('sss', '2027-01-01', '2027-02-26') $$,
  'the Super Admin moves one month''s due date');
select throws_ok(
  $$ insert into public.moved_due_dates (agency, month, due_on) values ('sss', '2027-01-01', '2027-02-20') $$,
  '23505', null, 'one moved date per agency and month');
select throws_ok(
  $$ insert into public.moved_due_dates (agency, month, due_on) values ('bir', '2027-01-01', '2027-01-30') $$,
  '23514', null, 'a moved date can''t be before the month''s last day');
select lives_ok(
  $$ update public.moved_due_dates set due_on = null where agency = 'sss' and month = '2027-01-01' $$,
  'a moved month is set back to its rule');
select throws_ok($$ delete from public.moved_due_dates $$, '42501', null, 'nobody deletes a moved month');
reset role;
select set_config('request.jwt.claims', '', true);

-- The Admin test account with Payroll View and Edit, not the Super Admin.
update public.roles set archived_at = now() where lower(name) = 'payroll clerk';
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000095', 'Payroll Clerk');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-000000000095', 'payroll', 'view'), ('00000000-0000-4000-a000-000000000095', 'payroll', 'edit');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000095' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*)::int from public.due_date_rules), 4, 'Payroll View reads the rules');
select is((select count(*)::int from public.moved_due_dates where month = '2027-01-01'), 1, 'Payroll View reads moved months');
select is_empty($$ update public.due_date_rules set day = 1 returning agency $$, 'Payroll Edit cannot change a rule');
select throws_ok(
  $$ insert into public.moved_due_dates (agency, month, due_on) values ('bir', '2027-02-01', '2027-03-20') $$,
  '42501', null, 'Payroll Edit cannot move a month');
reset role;

select * from finish();
rollback;
