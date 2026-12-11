-- An approved cutoff can't go back while a later cutoff of its pay year is
-- approved or locked: that one's year-end tax used its payslips (PAY-23).
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(4);

insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-f000-000000000901', '2042-10-01', '2042-10-15', '2042-10-15'),
  ('00000000-0000-4000-f000-000000000902', '2042-11-01', '2042-11-15', '2042-11-17');

create function pg_temp.approve(p_id uuid) returns void language plpgsql as $$
begin
  update public.cutoffs set status = 'in_review', status_note = null where id = p_id;
  insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
    values (p_id, '00000000-0000-4000-d000-000000000008', '{"v":1}', 8540, 7686);
  update public.cutoffs set status = 'approved' where id = p_id;
end;
$$;

select pg_temp.approve('00000000-0000-4000-f000-000000000901');
select pg_temp.approve('00000000-0000-4000-f000-000000000902');

select throws_ok(
  $$ update public.cutoffs set status = 'open', status_note = 'Fix a day' where id = '00000000-0000-4000-f000-000000000901' $$,
  '23514', 'Nov 1–15 is a later cutoff of the year and is approved, and its year-end tax uses this cutoff''s payslips. Send it back first.',
  'an approved cutoff waits for a later approved one to go back');

select lives_ok(
  $$ update public.cutoffs set status = 'in_review', status_note = 'Fix a day' where id = '00000000-0000-4000-f000-000000000902' $$,
  'the later cutoff goes back first');
select lives_ok(
  $$ update public.cutoffs set status = 'open', status_note = 'Fix a day' where id = '00000000-0000-4000-f000-000000000901' $$,
  'then the earlier one can go back');

select pg_temp.approve('00000000-0000-4000-f000-000000000901');
insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  values ('00000000-0000-4000-f000-000000000902', '00000000-0000-4000-d000-000000000008', '{"v":1}', 8540, 7686);
update public.cutoffs set status = 'approved', status_note = null where id = '00000000-0000-4000-f000-000000000902';
update public.cutoffs set status = 'locked' where id = '00000000-0000-4000-f000-000000000902';

select throws_ok(
  $$ update public.cutoffs set status = 'in_review', status_note = 'Fix a day' where id = '00000000-0000-4000-f000-000000000901' $$,
  '23514', 'Nov 1–15 is a later cutoff of the year and is locked, and its year-end tax uses this cutoff''s payslips. It''s locked, so correct this cutoff with an adjustment instead.',
  'a locked later cutoff keeps the earlier one approved');

select * from finish();
rollback;
