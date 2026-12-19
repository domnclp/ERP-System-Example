-- Certificate of employment prints (REC-8): Employees View prints and reads, pay needs
-- Payroll View, the database sets the number, who and when, release happens once, and
-- nothing else changes or deletes a print.
-- Run with:  npx supabase test db
begin;
select plan(19);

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
insert into public.roles (id, name) values ('00000000-0000-4000-a000-000000000093', 'Certificate clerk');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000093', 'employees', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-000000000093' where email = 'admin-test@example.test';
create temp table emp as select id from public.employees order by employee_no limit 1;
grant select on emp to authenticated;
-- Only this test's prints: a year no real print has.
create temp table mine (id uuid);
grant select, insert on mine to authenticated;

-- Employees View alone
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ with p as (insert into public.certificate_prints (employee_id) select id from emp returning id) insert into mine select id from p $$,
  'Employees View prints a certificate');
select lives_ok(
  $$ with p as (insert into public.certificate_prints (employee_id) select id from emp returning id) insert into mine select id from p $$,
  'a reprint is a new print');
select results_eq(
  $$ select printed_by = auth.uid(), printed_at = now(), with_pay, released_at is null from public.certificate_prints where id in (select id from mine) $$,
  $$ values (true, true, false, true), (true, true, false, true) $$,
  'who and when come from the sign-in and the clock, without pay and not yet released');
select results_eq(
  $$ select print_year::int from public.certificate_prints where id in (select id from mine) $$,
  $$ values (extract(year from now() at time zone 'Asia/Manila')::int), (extract(year from now() at time zone 'Asia/Manila')::int) $$,
  'the number is in the Manila year');
select is(
  (select max(sequence) - min(sequence) from public.certificate_prints where id in (select id from mine)),
  1, 'each print takes the next number in its year');
select throws_ok(
  $$ insert into public.certificate_prints (employee_id, with_pay) select id, true from emp $$,
  '42501', null, 'pay on a certificate needs Payroll View');
select throws_ok(
  $$ insert into public.certificate_prints (employee_id, sequence) select id, 9999 from emp $$,
  '42501', null, 'nobody picks the number');
select throws_ok(
  $$ insert into public.certificate_prints (employee_id, printed_by) select id, gen_random_uuid() from emp $$,
  '42501', null, 'nobody prints in someone else''s name');
select throws_ok(
  $$ insert into public.certificate_prints (employee_id, printed_at) select id, now() - interval '1 day' from emp $$,
  '42501', null, 'nobody backdates a print');

select lives_ok(
  $$ update public.certificate_prints set released_at = '2020-01-01' where id = (select min(id::text)::uuid from mine) $$,
  'Employees View marks a print as released');
select results_eq(
  $$ select released_by = auth.uid(), released_at = now() from public.certificate_prints where id = (select min(id::text)::uuid from mine) $$,
  $$ values (true, true) $$,
  'release saves the caller and now, whatever was sent');
select throws_ok(
  $$ update public.certificate_prints set released_at = now() where id = (select min(id::text)::uuid from mine) $$,
  '42501', 'This certificate is already marked as released.', 'a print is released once');
select throws_ok(
  $$ update public.certificate_prints set with_pay = true where id in (select id from mine) $$,
  '42501', null, 'nothing else on a print changes');
select throws_ok(
  $$ update public.certificate_prints set released_by = gen_random_uuid() where id in (select id from mine) $$,
  '42501', null, 'nobody releases in someone else''s name');
select throws_ok($$ delete from public.certificate_prints $$, '42501', null, 'nobody deletes a print');
select is(
  (select count(*)::int from public.admin_names(array[auth.uid()])),
  1, 'Employees View reads who printed and released through admin_names');
reset role;
select set_config('request.jwt.claims', '', true);

-- Employees View and Payroll View
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-000000000093', 'payroll', 'view');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.certificate_prints (employee_id, with_pay) select id, true from emp $$,
  'Payroll View prints one with pay');
reset role;
select set_config('request.jwt.claims', '', true);

-- No Employees View
delete from public.role_permissions where role_id = '00000000-0000-4000-a000-000000000093' and module = 'employees';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*)::int from public.certificate_prints), 0, 'without Employees View no print is seen');
select throws_ok(
  $$ insert into public.certificate_prints (employee_id) select id from emp $$,
  '42501', null, 'without Employees View no certificate is printed');
reset role;

select * from finish();
rollback;
