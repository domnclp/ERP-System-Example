-- Previous employer pay (PAY-23): access and the lock after a year-end adjustment.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(7);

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

-- An employee with no year-end payslip, and one whose 2026 payslip squared the year.
create temp table t as
  select (select id from public.employees order by employee_no limit 1) as free_one,
         (select p.employee_id from public.payslips p join public.cutoffs c on c.id = p.cutoff_id
          where p.archived_at is null and c.status in ('approved', 'locked') and extract(year from c.pay_month) = 2026
            -- Never the free one: the latest cutoff pays everyone, so pick another employee on purpose.
            and p.employee_id <> (select id from public.employees order by employee_no limit 1)
          order by c.period_end desc, p.employee_id limit 1) as squared;
grant select on t to authenticated;
alter table public.payslips disable trigger payslips_rules;
update public.payslips p set lines = p.lines || '{"yearEnd": {"taxable": "0.00", "due": "0.00", "withheld": "0.00"}}'
  where p.id = (select p2.id from public.payslips p2 join public.cutoffs c on c.id = p2.cutoff_id
                where p2.employee_id = (select squared from t) and p2.archived_at is null
                  and c.status in ('approved', 'locked') and extract(year from c.pay_month) = 2026
                order by c.period_end desc limit 1);
alter table public.payslips enable trigger payslips_rules;

set local role anon;
select throws_ok($$ select count(*) from public.previous_employer_pay $$, '42501', null, 'signed-out visitors cannot read previous employer pay');
reset role;

select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.previous_employer_pay (employee_id, year, taxable_pay, tax_withheld) values ((select free_one from t), 2026, 120000, 1500) $$,
  'Payroll Edit can enter a previous employer''s figures');
select throws_ok(
  $$ insert into public.previous_employer_pay (employee_id, year, taxable_pay, tax_withheld) values ((select free_one from t), 2026, 1, 0) $$,
  '23505', null, 'one row per employee and year');
select lives_ok(
  $$ update public.previous_employer_pay set tax_withheld = 1800 where employee_id = (select free_one from t) and year = 2026 $$,
  'they can change until a year-end adjustment uses them');
select throws_ok(
  $$ insert into public.previous_employer_pay (employee_id, year, taxable_pay, tax_withheld) values ((select squared from t), 2026, 100, 0) $$,
  '23514', null, 'an approved year-end adjustment locks the year''s figures');
select throws_ok(
  $$ update public.previous_employer_pay set employee_id = (select squared from t) where employee_id = (select free_one from t) and year = 2026 $$,
  '23514', null, 'a row can''t be moved onto a locked employee and year');
select throws_ok($$ delete from public.previous_employer_pay $$, '42501', null, 'nobody can hard-delete previous employer pay');
reset role;

select * from finish();
rollback;
