-- PAY-23: an adjustment's kind. An other benefit is added to pay only and is
-- never ticked Taxable. PAY-8: a basic correction is unpaid days worked or
-- overpaid days, so it may be added or deducted. A 13th-month shortfall is
-- added only. PAY-26: retirement pay is added only, never ticked Taxable, and
-- once per employee while it's live.
-- Any other kind is refused.
begin;
select plan(14);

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

update public.admin_accounts set archived_at = null, role_id = (select id from public.roles where name = 'Admin')
where email = 'admin-test@example.test';
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000301', '2031-12-01', '2031-12-15', '2031-12-15');

select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 20000, 'Christmas bonus 2031', 'other_benefit') $$,
  'an other benefit can be added');
insert into public.adjustments (employee_id, cutoff_id, amount, reason)
  values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 500, 'Back pay 2031');
select is((select kind from public.adjustments where reason = 'Back pay 2031'), 'other', 'an adjustment is other by default');
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', -500, 'Bonus taken back', 'other_benefit') $$,
  '23514', null, 'an other benefit cannot be a deduction');
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind, taxable)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 500, 'Taxed bonus', 'other_benefit', true) $$,
  '23514', null, 'an other benefit cannot be ticked Taxable');
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind, taxable)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 1700, 'Worked Dec 1 and 2', 'basic_correction', true) $$,
  'unpaid days worked can be added');
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind, taxable)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', -850, 'Paid for Dec 3, was absent', 'basic_correction', true) $$,
  'overpaid days can be deducted');
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 600, '13th month 2030: what was earned after December 24', 'thirteenth_month_shortfall') $$,
  'a 13th-month shortfall can be added');
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', -600, 'Shortfall taken back', 'thirteenth_month_shortfall') $$,
  '23514', null, 'a 13th-month shortfall cannot be a deduction');
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 204750, 'Retirement pay (RA 7641): 13 years × 22.5 days × ₱700.00', 'retirement_pay') $$,
  'retirement pay can be added');
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind, taxable)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 204750, 'Taxed retirement pay', 'retirement_pay', true) $$,
  '23514', null, 'retirement pay cannot be ticked Taxable');
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 0, 'No retirement pay', 'retirement_pay') $$,
  '23514', null, 'retirement pay must be above ₱0');
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 204750, 'Retirement pay again', 'retirement_pay') $$,
  '23505', null, 'a second retirement pay is refused');
update public.adjustments set archived_at = now() where kind = 'retirement_pay';
select lives_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 204750, 'Retirement pay again', 'retirement_pay') $$,
  'retirement pay can be added again once the first is archived');
select throws_ok(
  $$ insert into public.adjustments (employee_id, cutoff_id, amount, reason, kind)
     values ('00000000-0000-4000-d000-000000000008', '00000000-0000-4000-e000-000000000301', 500, 'Gift', 'de_minimis') $$,
  '23514', null, 'an unknown kind is refused');
reset role;

select * from finish();
rollback;
