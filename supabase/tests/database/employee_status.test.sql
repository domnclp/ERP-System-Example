-- The employee status (final-pay ticket 01): Separated means the job ended,
-- for any reason. Run with:  npx supabase test db
begin;
select plan(7);

select enum_has_labels('public', 'employee_status', array['active', 'on_leave', 'separated'],
  'the status is Active, On leave or Separated');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc ilike '%resigned%'),
  0, 'no database function still says resigned');

select is(
  (select status::text from public.employees where employee_no = 'AEP-2020-001'),
  'separated', 'the seed''s leaver is Separated');

-- Archiving waits for the month's second cutoff (PAY-4, remittance ticket 03):
-- it saves the month's employer share for anyone paid on the first.
insert into public.employees (id, first_name, last_name, hire_date, employment_type, department_id, job_designation_id)
  values ('00000000-0000-4000-d000-000000000401', 'Juan', 'Dela Cruz', '2043-01-02', 'regular', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b100-000000000013');
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000411', '2043-09-01', '2043-09-15', '2043-09-15');
update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000411';
insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  values ('00000000-0000-4000-f000-000000000411', '00000000-0000-4000-d000-000000000401', '{"v":1}', 8540, 7686);
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000411';

create function pg_temp.archive_juan() returns void language sql as $$
  update public.employees set archived_at = now() where id = '00000000-0000-4000-d000-000000000401';
$$;

select throws_ok($$ select pg_temp.archive_juan() $$, '23514',
  'Juan is on September''s second cutoff. Archive them after it''s approved.',
  'archiving waits while the second cutoff doesn''t exist yet');

insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000412', '2043-09-16', '2043-09-30', '2043-09-30');
select throws_ok($$ select pg_temp.archive_juan() $$, '23514', null, 'archiving waits while the second cutoff is Open');

update public.cutoffs set status = 'in_review' where id = '00000000-0000-4000-f000-000000000412';
select throws_ok($$ select pg_temp.archive_juan() $$, '23514', null, 'archiving waits while the second cutoff is In review');

insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  values ('00000000-0000-4000-f000-000000000412', '00000000-0000-4000-d000-000000000401', '{"v":1}', 0, 0);
update public.cutoffs set status = 'approved' where id = '00000000-0000-4000-f000-000000000412';
select lives_ok($$ select pg_temp.archive_juan() $$, 'archiving works once the second cutoff is approved');

select * from finish();
rollback;
