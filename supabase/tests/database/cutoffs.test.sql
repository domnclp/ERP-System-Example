-- Payroll settings, cutoffs and holidays: access and date rules.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(35);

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
-- A special working day in a year the local data leaves empty (db:year fills 2026).
insert into public.holidays (holiday_date, name, kind) values ('2031-02-25', 'Test special working day', 'special_working');

set local role anon;
select throws_ok($$ select count(*) from public.cutoffs $$, '42501', null, 'signed-out visitors cannot read cutoffs');
reset role;

-- The Admin role has Payroll View, Create and Edit, but not Delete (archive).
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select rest_days from public.payroll_settings), '{0}'::smallint[], 'Admin can read the payroll settings');
select ok((select count(*) from public.holidays where holiday_date between '2026-01-01' and '2026-12-31') >= 18, 'the 2026 holidays are there');
select is((select kind::text from public.holidays where holiday_date = '2027-01-01' and archived_at is null), 'regular', 'New Year''s Day 2027 is a regular holiday (Proc. 1427)');
select is((select kind::text from public.holidays where holiday_date = '2027-02-25' and archived_at is null), 'special_working', 'Feb 25, 2027 is a special working day (Proc. 1427)');

select lives_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2031-01-01', '2031-01-15', '2031-01-20') $$,
  'Admin can add a cutoff');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2031-01-10', '2031-01-25', '2031-01-30') $$,
  '23P01', null, 'cutoffs cannot overlap');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2031-02-01', '2031-02-15', '2031-02-14') $$,
  '23514', null, 'the pay day cannot be before the period end');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2031-02-01', '2031-02-15', '2031-03-04') $$,
  '23514', null, 'the pay day is at most 16 days after the period end');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2031-04-01', '2031-04-17', '2031-04-21') $$,
  '23514', null, 'a cutoff covers at most 16 days');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2030-12-20', '2030-12-31', '2031-01-05') $$,
  '23514', 'Jan 5 is a Sunday rest day. Choose a working day.', 'the pay day cannot be a rest day');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2026-11-16', '2026-11-28', '2026-11-30') $$,
  '23514', 'Nov 30 is Bonifacio Day. Choose a working day.', 'the pay day cannot be a holiday');
select lives_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2031-02-16', '2031-02-24', '2031-02-25') $$,
  'a special working day can be the pay day');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day, status) values ('2031-03-01', '2031-03-15', '2031-03-20', 'approved') $$,
  '42501', null, 'a new cutoff always starts open');
select lives_ok(
  $$ update public.cutoffs set pay_day = '2031-01-21' where period_start = '2031-01-01' $$,
  'an open cutoff''s dates can change');
select throws_ok(
  $$ update public.cutoffs set pay_day = '2031-01-26' where period_start = '2031-01-01' $$,
  '23514', 'Jan 26 is a Sunday rest day. Choose a working day.', 'a changed pay day must be a working day too');

-- A holiday added later may land on a saved pay day (PAY-18); the cutoff
-- can't go to review until the pay day changes.
select lives_ok(
  $$ insert into public.holidays (holiday_date, name, kind) values ('2031-01-21', 'Test Holiday', 'special_non_working') $$,
  'a holiday can land on a saved pay day');
select throws_ok(
  $$ update public.cutoffs set status = 'in_review' where period_start = '2031-01-01' $$,
  '23514', 'Change the pay day first: Jan 21 is Test Holiday.', 'a cutoff whose pay day is now a holiday can''t go to review');
select lives_ok(
  $$ update public.cutoffs set pay_day = '2031-01-23' where period_start = '2031-01-01' $$,
  'the pay day can move off the holiday');
select throws_ok(
  $$ update public.cutoffs set archived_at = now() where period_start = '2031-01-01' $$,
  '42501', null, 'archiving a cutoff needs Payroll Delete');
select lives_ok(
  $$ update public.payroll_settings set grace_minutes = 10 $$,
  'Admin can change the work schedule');
select throws_ok(
  $$ update public.payroll_settings set grace_minutes = 90 $$,
  '23514', null, 'the grace period stays between 0 and 60 minutes');
select throws_ok(
  $$ update public.payroll_settings set afternoon_start = '11:30' $$,
  '23514', null, 'the afternoon can''t start before the morning ends');
select throws_ok(
  $$ update public.payroll_settings set morning_break_start = '11:55', morning_break_end = '12:10' $$,
  '23514', null, 'a short break stays inside its session');
select lives_ok(
  $$ update public.payroll_settings set work_start = '07:30', morning_end = '12:00', afternoon_start = '13:00', work_end = '17:00' $$,
  'the two sessions can be saved in order');
select throws_ok($$ delete from public.holidays $$, '42501', null, 'nobody can hard-delete a holiday');
reset role;

-- Once a cutoff is past Open, its dates are fixed, whoever asks.
select set_config('request.jwt.claims', '', true);
update public.cutoffs set status = 'in_review' where period_start = '2031-01-01';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ update public.cutoffs set pay_day = '2031-01-22' where period_start = '2031-01-01' $$,
  '42501', 'Only an open cutoff''s dates can change.', 'a cutoff in review keeps its dates');
reset role;

-- The pay interval (PAY-18): at most 16 days to the next cutoff's pay day.
select set_config('request.jwt.claims', '', true);
insert into public.cutoffs (period_start, period_end, pay_day) values ('2033-01-01', '2033-01-15', '2033-01-19');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2033-01-16', '2033-01-31', '2033-02-05') $$,
  '23514', 'The pay day can''t be more than 16 days after the last one, January 19. Choose February 4 or earlier.',
  'a pay day 17 days after the previous one is refused');
select lives_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2033-01-16', '2033-01-31', '2033-02-04') $$,
  'a pay day 16 days after the previous one is accepted');
select throws_ok(
  $$ update public.cutoffs set pay_day = '2033-01-18' where period_start = '2033-01-01' $$,
  '23514', 'The next cutoff is paid February 4, more than 16 days after this pay day. Choose a pay day from January 19.',
  'a pay day that leaves the next one 17 days later is refused');
select lives_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2033-02-02', '2033-02-15', '2033-03-01') $$,
  'a cutoff after a gap has no pay interval to check');
-- An archived cutoff doesn't count, so C's pay day can move; restoring it is checked.
insert into public.cutoffs (period_start, period_end, pay_day, archived_at) values ('2033-02-16', '2033-02-28', '2033-03-14', now());
select lives_ok(
  $$ update public.cutoffs set pay_day = '2033-02-16' where period_start = '2033-02-02' $$,
  'an archived cutoff never blocks a pay day');
select throws_ok(
  $$ update public.cutoffs set archived_at = null where period_start = '2033-02-16' $$,
  '23514', 'The pay day can''t be more than 16 days after the last one, February 16. Choose March 4 or earlier.',
  'restoring a cutoff that breaks the pay interval is refused');

-- Without Payroll View there's nothing to see.
select set_config('request.jwt.claims', '', true);
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000fe', 'Records Clerk (test)');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000fe'
  where email = 'admin-test@example.test';
select pg_temp.act_as('admin-test@example.test', 'aal2');
select is((select count(*) from public.holidays), 0::bigint, 'no Payroll View, no holidays');
select throws_ok(
  $$ insert into public.cutoffs (period_start, period_end, pay_day) values ('2032-01-01', '2032-01-15', '2032-01-16') $$,
  '42501', null, 'creating a cutoff needs Payroll Create');
reset role;

select * from finish();
rollback;
