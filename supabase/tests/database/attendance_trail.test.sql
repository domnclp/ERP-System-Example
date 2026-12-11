-- The database records who entered or changed a day and when.
begin;
select plan(3);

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
insert into public.cutoffs (id, period_start, period_end, pay_day) values
  ('00000000-0000-4000-e000-000000000201', '2031-02-01', '2031-02-15', '2031-02-15');
insert into public.attendance_days (id, employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out) values
  ('00000000-0000-4000-e000-000000000202', '00000000-0000-4000-d000-000000000008', '2031-02-05', 'present', '08:40', '12:00', '13:00', '17:00');

select pg_temp.act_as('admin-test@example.test', 'aal2');

insert into public.attendance_days (employee_id, work_date, status, entered_by, excused, excused_by, excused_at, note)
  values ('00000000-0000-4000-d000-000000000008', '2031-02-06', 'absent', auth.uid(), false, gen_random_uuid(), '2000-01-01', null);
select ok(
  (select entered_by = auth.uid() and entered_at > now() - interval '1 minute' and excused_by is null and excused_at is null
     from public.attendance_days where work_date = '2031-02-06' and employee_id = '00000000-0000-4000-d000-000000000008' and archived_at is null),
  'a new day records who entered it and when, and no excuse the page made up');

update public.attendance_days set status = 'absent' where id = '00000000-0000-4000-e000-000000000202';
select ok(
  (select entered_by = auth.uid() and entered_at > now() - interval '1 minute' from public.attendance_days where id = '00000000-0000-4000-e000-000000000202'),
  'changing the attendance records who changed it and when');

update public.attendance_days set entered_by = gen_random_uuid(), entered_at = '2000-01-01' where id = '00000000-0000-4000-e000-000000000202';
select ok(
  (select entered_by = auth.uid() and entered_at > '2001-01-01' from public.attendance_days where id = '00000000-0000-4000-e000-000000000202'),
  'the page can''t rewrite who entered a day');
reset role;

select * from finish();
rollback;
