-- PAY-6, PAY-20: Signed on records the date the employee signed the consent form.
-- It can be set once, from empty to a date, at any cutoff status. Everything else
-- on a locked cutoff's bale and adjustments stays fixed (adr/0006).
begin;
select plan(13);

create function pg_temp.act_as(p_email text) returns void
language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', (select id from auth.users where email = p_email), 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
  set local role authenticated;
end;
$$;

update public.admin_accounts set archived_at = null, role_id = (select id from public.roles where name = 'Admin')
where email = 'admin-test@example.test';

insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000401', '2042-12-01', '2042-12-15', '2042-12-15'),
  ('00000000-0000-4000-e000-000000000402', '2043-01-01', '2043-01-15', '2043-01-15');
insert into public.cash_advances (id, cutoff_id, employee_id, days) values
  ('00000000-0000-4000-e000-000000000403', '00000000-0000-4000-e000-000000000401', '00000000-0000-4000-d000-000000000008', 1),
  ('00000000-0000-4000-e000-000000000404', '00000000-0000-4000-e000-000000000402', '00000000-0000-4000-d000-000000000008', 1);
insert into public.adjustments (id, employee_id, cutoff_id, amount, reason) values
  ('00000000-0000-4000-e000-000000000405', '00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000401', -500, 'Broken printer'),
  ('00000000-0000-4000-e000-000000000406', '00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000401', -300, 'Lost ID'),
  ('00000000-0000-4000-e000-000000000407', '00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000401', -200, 'Lost key');

-- Approve the bale, then lock the cutoff.
select pg_temp.act_as('super-admin-test@example.test');
select public.decide_cash_advance(id, cutoff_id, updated_at, 'approved') from public.cash_advances where id = '00000000-0000-4000-e000-000000000403';
reset role;
select set_config('request.jwt.claims', '', true);
update public.cutoffs set status = 'in_review', status_note = null where id = '00000000-0000-4000-e000-000000000401';
insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  values ('00000000-0000-4000-e000-000000000401', '00000000-0000-4000-d000-000000000008', '{"v":1}', 8540, 7686);
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-e000-000000000401';
update public.cutoffs set status = 'locked' where id = '00000000-0000-4000-e000-000000000401';

-- Payroll View and Delete, no Edit.
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000fd', 'No payroll edit (consent test)');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-0000000000fd', 'payroll', 'view'),
  ('00000000-0000-4000-a000-0000000000fd', 'payroll', 'delete');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000fd' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test');
select throws_ok(
  $$ update public.cash_advances set signed_on = '2026-01-10' where id = '00000000-0000-4000-e000-000000000403' $$,
  '42501', 'You don''t have permission to edit this.', 'Signed on on a bale needs Payroll Edit');
update public.adjustments set signed_on = '2026-01-10' where id = '00000000-0000-4000-e000-000000000405';
select is((select signed_on from public.adjustments where id = '00000000-0000-4000-e000-000000000405'), null,
  'Signed on on an adjustment needs Payroll Edit');
reset role;
select set_config('request.jwt.claims', '', true);

update public.admin_accounts set role_id = (select id from public.roles where name = 'Admin') where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test');
select lives_ok(
  $$ update public.cash_advances set signed_on = '2026-01-10' where id = '00000000-0000-4000-e000-000000000403' $$,
  'Signed on can be set on a locked cutoff''s bale');
select lives_ok(
  $$ update public.adjustments set signed_on = '2026-01-10' where id = '00000000-0000-4000-e000-000000000405' $$,
  'Signed on can be set on a locked cutoff''s adjustment');
select is((select signed_on from public.adjustments where id = '00000000-0000-4000-e000-000000000405'), '2026-01-10'::date, 'and it is saved');
select throws_ok(
  $$ update public.cash_advances set signed_on = '2026-01-11' where id = '00000000-0000-4000-e000-000000000403' $$,
  '42501', 'That cutoff is past Open, so its cash advances are fixed.', 'a bale''s Signed on is set once');
select throws_ok(
  $$ update public.adjustments set signed_on = '2026-01-11' where id = '00000000-0000-4000-e000-000000000405' $$,
  '42501', 'Adjustments go on an open cutoff.', 'an adjustment''s Signed on is set once');
select throws_ok(
  $$ update public.cash_advances set days = 2 where id = '00000000-0000-4000-e000-000000000403' $$,
  '42501', 'That cutoff is past Open, so its cash advances are fixed.', 'a locked bale''s days stay fixed');
select throws_ok(
  $$ update public.adjustments set amount = -100 where id = '00000000-0000-4000-e000-000000000406' $$,
  '42501', 'Adjustments go on an open cutoff.', 'a locked adjustment''s amount stays fixed');
select throws_ok(
  $$ update public.adjustments set signed_on = '2026-01-10', amount = -100 where id = '00000000-0000-4000-e000-000000000407' $$,
  '42501', 'Adjustments go on an open cutoff.', 'Signed on can''t carry another change with it');

-- A form can't be signed in the future, in Manila.
select throws_ok(
  $$ update public.adjustments set signed_on = (now() at time zone 'Asia/Manila')::date + 1 where id = '00000000-0000-4000-e000-000000000406' $$,
  '23514', null, 'an adjustment''s Signed on can''t be in the future');
select throws_ok(
  $$ update public.cash_advances set signed_on = (now() at time zone 'Asia/Manila')::date + 1 where id = '00000000-0000-4000-e000-000000000404' $$,
  '23514', null, 'a bale''s Signed on can''t be in the future');

-- On an open cutoff too, Signed on is set once.
update public.cash_advances set signed_on = '2026-01-28' where id = '00000000-0000-4000-e000-000000000404';
select throws_ok(
  $$ update public.cash_advances set signed_on = null where id = '00000000-0000-4000-e000-000000000404' $$,
  '42501', 'Signed on is already saved and can''t change.', 'an open cutoff''s bale keeps its Signed on');
reset role;

select * from finish();
rollback;
