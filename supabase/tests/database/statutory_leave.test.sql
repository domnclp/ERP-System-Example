-- Statutory leave (PAY-27): who qualifies, the caps, the picker and the day requests.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(46);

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
-- Mark (married man, delivery Apr 2), Ana (married woman), Sam (single man),
-- Pedro (married man, his fifth delivery on Apr 1), Lea (solo parent, ID expired),
-- Rina (solo parent hired Jan 6, 2031), Joy (woman). Apr 1 to 15, 2031, Sundays off.
insert into public.employees (id, employee_no, first_name, last_name, department_id, job_designation_id, hire_date, status, employment_type) values
  ('00000000-0000-4000-d000-000000000911', 'EMP-9911', 'Mark', 'Ama', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular'),
  ('00000000-0000-4000-d000-000000000912', 'EMP-9912', 'Ana', 'Ina', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular'),
  ('00000000-0000-4000-d000-000000000913', 'EMP-9913', 'Sam', 'Solo', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular'),
  ('00000000-0000-4000-d000-000000000914', 'EMP-9914', 'Pedro', 'Lima', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular'),
  ('00000000-0000-4000-d000-000000000915', 'EMP-9915', 'Lea', 'Uno', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular'),
  ('00000000-0000-4000-d000-000000000916', 'EMP-9916', 'Rina', 'Bago', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2031-01-06', 'active', 'regular'),
  ('00000000-0000-4000-d000-000000000917', 'EMP-9917', 'Joy', 'Dos', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular');
insert into public.employee_personal_details (employee_id, sex, civil_status) values
  ('00000000-0000-4000-d000-000000000911', 'male', 'married'),
  ('00000000-0000-4000-d000-000000000912', 'female', 'married'),
  ('00000000-0000-4000-d000-000000000913', 'male', 'single'),
  ('00000000-0000-4000-d000-000000000914', 'male', 'married'),
  ('00000000-0000-4000-d000-000000000917', 'female', 'single');
insert into public.employee_personal_details (employee_id, sex, civil_status, solo_parent, solo_parent_id_no, solo_parent_id_expires) values
  ('00000000-0000-4000-d000-000000000915', 'female', 'single', true, 'SP-1', '2030-01-01'),
  ('00000000-0000-4000-d000-000000000916', 'female', 'single', true, 'SP-2', '2032-01-01');
insert into public.deliveries (employee_id, delivered_on) values
  ('00000000-0000-4000-d000-000000000911', '2031-04-02'),
  ('00000000-0000-4000-d000-000000000912', '2031-04-02'),
  ('00000000-0000-4000-d000-000000000913', '2031-04-02'),
  ('00000000-0000-4000-d000-000000000914', '2026-01-10'), ('00000000-0000-4000-d000-000000000914', '2027-01-10'),
  ('00000000-0000-4000-d000-000000000914', '2028-01-10'), ('00000000-0000-4000-d000-000000000914', '2029-01-10'),
  ('00000000-0000-4000-d000-000000000914', '2031-04-01');
insert into public.cutoffs (id, period_start, period_end, pay_day, pay_month, half)
  values ('00000000-0000-4000-c000-000000000911', '2031-04-01', '2031-04-15', '2031-04-15', '2031-04-01', 'first');

-- A timekeeper: Payroll View, Create and Edit, no Payroll Approve, so no personal details.
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000fb', 'Timekeeper (test)');
insert into public.role_permissions (role_id, module, action) values
  ('00000000-0000-4000-a000-0000000000fb', 'attendance', 'view'),
  ('00000000-0000-4000-a000-0000000000fb', 'attendance', 'create'),
  ('00000000-0000-4000-a000-0000000000fb', 'attendance', 'edit');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000fb' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000911', '2031-04-01', 'paternity_leave', 'manual') $$,
  '23514', 'Paternity leave starts on or after a delivery. Record the delivery on the employee page.', 'refused before the delivery');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000912', '2031-04-03', 'paternity_leave', 'manual') $$,
  '23514', 'Paternity leave is for a married man. Set the sex to Male on the employee page.', 'refused for a woman');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000913', '2031-04-03', 'paternity_leave', 'manual') $$,
  '23514', 'Paternity leave is for a married man. Set his civil status to Married on the employee page.', 'refused for a single man');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000914', '2031-04-03', 'paternity_leave', 'manual') $$,
  '23514', 'Paternity leave covers the first 4 deliveries only. The Apr 1, 2031 delivery is number 5.', 'refused for a fifth delivery');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000911', '2031-04-06', 'paternity_leave', 'manual') $$,
  '23514', 'Apr 6 is a rest day, not a working day. Leave is only for working days.', 'refused on a rest day');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source)
     select '00000000-0000-4000-d000-000000000911', d, 'paternity_leave', 'manual'
     from unnest('{2031-04-02,2031-04-03,2031-04-04,2031-04-05,2031-04-07,2031-04-08,2031-04-09}'::date[]) d $$,
  'allowed for the first 7 working days from the delivery');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000911', '2031-04-10', 'paternity_leave', 'manual') $$,
  '23514', 'All 7 days of paternity leave for this delivery are used.', 'an eighth day for one delivery is refused');

-- Solo parent leave (RA 11861): 7 working days a year after 6 months since hire.
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000913', '2031-04-03', 'solo_parent_leave', 'manual') $$,
  '23514', 'Solo parent leave is for a solo parent. Mark them as a solo parent on the employee page.', 'solo parent leave refused for someone not marked a solo parent');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000916', '2031-04-03', 'solo_parent_leave', 'manual') $$,
  '23514', 'Solo parent leave needs 6 months since the hire date. It opens on Jul 6, 2031.', 'solo parent leave refused under 6 months since hire');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source)
     select '00000000-0000-4000-d000-000000000915', d, 'solo_parent_leave', 'manual'
     from unnest('{2031-04-01,2031-04-02,2031-04-03,2031-04-04,2031-04-05,2031-04-07,2031-04-08}'::date[]) d $$,
  'solo parent leave allowed for 7 days with an expired ID');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000915', '2031-04-09', 'solo_parent_leave', 'manual') $$,
  '23514', 'All 7 days of solo parent leave for 2031 are used.', 'an eighth solo parent day in the year is refused');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000915', '2032-01-05', 'solo_parent_leave', 'manual') $$,
  'solo parent leave starts again in January');

-- Confidential leave (RA 9262 Sec. 43): a woman, 10 working days a year plus extensions.
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000911', '2031-04-03', 'vawc_leave', 'manual') $$,
  '23514', 'Confidential leave is for a woman. Set the sex to Female on the employee page.', 'Confidential leave refused for a man');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source)
     select '00000000-0000-4000-d000-000000000912', d, 'vawc_leave', 'manual'
     from unnest('{2031-04-01,2031-04-02,2031-04-03,2031-04-04,2031-04-05,2031-04-07,2031-04-08,2031-04-09,2031-04-10,2031-04-11}'::date[]) d $$,
  'Confidential leave allowed for 10 days');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000912', '2031-04-12', 'vawc_leave', 'manual') $$,
  '23514', 'All Confidential leave days for 2031 are used. Extra days need a protection order, entered on the employee page.', 'the eleventh Confidential leave day is refused');
select throws_ok(
  $$ insert into public.confidential_leave_extensions (employee_id, year, extra_days, order_ref) values ('00000000-0000-4000-d000-000000000912', 2031, 5, 'PO-1') $$,
  '42501', null, 'the timekeeper cannot enter extra days');
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.confidential_leave_extensions (employee_id, year, extra_days, order_ref) values
  ('00000000-0000-4000-d000-000000000912', 2031, 5, 'PO-1'),
  ('00000000-0000-4000-d000-000000000912', 2030, 30, 'PO-0');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000912', '2031-04-12', 'vawc_leave', 'manual') $$,
  'allowed after 5 extra days are entered for the year');
select is(
  (select days_left from public.statutory_leave_open('00000000-0000-4000-d000-000000000912', '2031-04-14', '2031-04-14') where status = 'vawc_leave'),
  4, 'the picker counts the extra days of that year only');
select is((select count(*) from public.confidential_leave_extensions), 0::bigint, 'the timekeeper reads no extensions');

-- Special leave for women (RA 9710 Sec. 18): a woman, 6 months since hire, up
-- to 2 months from the first day. Joy's leave starts Mon Mar 3, 2031.
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000911', '2031-04-03', 'special_leave_women', 'manual') $$,
  '23514', 'Special leave for women is for a woman. Set the sex to Female on the employee page.', 'special leave for women refused for a man');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000916', '2031-04-03', 'special_leave_women', 'manual') $$,
  '23514', 'Special leave for women needs 6 months since the hire date. It opens on Jul 6, 2031.', 'special leave for women refused under 6 months since hire');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source)
     select '00000000-0000-4000-d000-000000000917', d::date, 'special_leave_women', 'manual'
     from generate_series('2031-03-03'::date, '2031-05-02'::date, interval '1 day') d
     where extract(dow from d) <> 0 and d::date not between '2031-04-01' and '2031-04-02' $$,
  'special leave for women allowed on every working day for 2 months, across rest days');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source)
     select '00000000-0000-4000-d000-000000000917', d, 'vawc_leave', 'manual' from unnest('{2031-04-01,2031-04-02}'::date[]) d $$,
  'other leave inside the run');
select is(
  (select days_left from public.statutory_leave_open('00000000-0000-4000-d000-000000000917', '2031-04-30', '2031-04-30') where status = 'special_leave_women'),
  3, 'the picker counts the working days left to the last day');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000917', '2031-05-03', 'special_leave_women', 'manual') $$,
  '23514', 'Special leave for women lasts 2 months from its first day, Mar 3, 2031. Its last day was May 2, 2031.', 'a day 2 months after the first day is refused');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values
     ('00000000-0000-4000-d000-000000000917', '2031-05-05', 'absent', 'manual'),
     ('00000000-0000-4000-d000-000000000917', '2031-05-06', 'special_leave_women', 'manual') $$,
  'a working day off the leave ends the run, so a new leave can start');

-- Maternity leave allocation (RA 11210 Sec. 6): any sex or civil status, on or
-- after a delivery, 7 days per delivery. Sam is a single man; his delivery is Apr 2.
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000913', '2031-04-01', 'maternity_leave_allocation', 'manual') $$,
  '23514', 'Maternity leave allocation starts on or after a delivery. Record the delivery on the employee page.', 'the allocation is refused before the delivery');
select lives_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source)
     select '00000000-0000-4000-d000-000000000913', d, 'maternity_leave_allocation', 'manual'
     from unnest('{2031-04-02,2031-04-03,2031-04-04,2031-04-05,2031-04-07,2031-04-08,2031-04-09}'::date[]) d $$,
  'the allocation is allowed for 7 working days from the delivery, for a single man');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000913', '2031-04-10', 'maternity_leave_allocation', 'manual') $$,
  '23514', 'All 7 days of maternity leave allocation for this delivery are used.', 'an eighth allocation day is refused');
-- One mother gives 7 days in all: Mark's delivery is also Apr 2, so Sam's 7 days count.
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000911', '2031-04-14', 'maternity_leave_allocation', 'manual') $$,
  '23514', 'All 7 days of maternity leave allocation for the Apr 2, 2031 delivery are used, counting another employee with the same delivery.',
  'the allocation is shared by everyone with the same delivery');
-- The mother isn't given her own days: Mia's maternity leave covers her Jun 2 delivery.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.employees (id, employee_no, first_name, last_name, department_id, job_designation_id, hire_date, status, employment_type) values
  ('00000000-0000-4000-d000-000000000918', 'EMP-9918', 'Mia', 'Tres', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-b100-000000000042', '2020-01-06', 'active', 'regular');
insert into public.employee_personal_details (employee_id, sex, civil_status) values ('00000000-0000-4000-d000-000000000918', 'female', 'married');
insert into public.deliveries (employee_id, delivered_on) values ('00000000-0000-4000-d000-000000000918', '2031-06-02');
insert into public.maternity_leave_periods (employee_id, starts_on, days, filed_on) values ('00000000-0000-4000-d000-000000000918', '2031-06-01', 105, '2031-05-20');
select pg_temp.act_as('admin-test@example.test', 'aal2');
select throws_ok(
  $$ insert into public.attendance_days (employee_id, work_date, status, source) values ('00000000-0000-4000-d000-000000000918', '2031-09-15', 'maternity_leave_allocation', 'manual') $$,
  '23514', 'Maternity leave allocation is for the father or a caregiver. Her maternity leave covers the Jun 2, 2031 delivery.',
  'the mother can''t take the allocation for her own delivery');
select is(
  (select count(*) from public.statutory_leave_open('00000000-0000-4000-d000-000000000918', '2031-09-15', '2031-09-15') where status = 'maternity_leave_allocation'),
  0::bigint, 'the picker offers the mother no allocation');

-- The picker: days left and reasons, nothing else.
select results_eq(
  $$ select work_date, status::text, days_left, reason from public.statutory_leave_open('00000000-0000-4000-d000-000000000911', '2031-04-01', '2031-04-02') where status = 'paternity_leave' $$,
  $$ values ('2031-04-01'::date, 'paternity_leave', 0, 'Paternity leave starts on or after a delivery. Record the delivery on the employee page.'),
            ('2031-04-02'::date, 'paternity_leave', 0, null::text) $$,
  'the picker says why a kind is closed, and the days left');
select is(
  pg_get_function_result('public.statutory_leave_open(uuid, date, date)'::regprocedure),
  'TABLE(work_date date, status attendance_status, days_left integer, reason text)',
  'the picker returns no personal details');
select is(
  (select array_agg(distinct status::text order by status::text) from public.statutory_leave_open('00000000-0000-4000-d000-000000000911', '2031-04-01', '2031-04-02')),
  '{maternity_leave_allocation,paternity_leave}'::text[], 'the picker offers a married man with a delivery only the kinds he can have');
select is(
  (select array_agg(distinct status::text order by status::text) from public.statutory_leave_open('00000000-0000-4000-d000-000000000913', '2031-04-01', '2031-04-02')),
  '{maternity_leave_allocation}'::text[], 'the picker offers a single man no paternity leave and no leave for women');
select is(
  (select array_agg(distinct status::text order by status::text) from public.statutory_leave_open('00000000-0000-4000-d000-000000000915', '2031-04-01', '2031-04-02')),
  '{solo_parent_leave,special_leave_women,vawc_leave}'::text[], 'the picker offers a solo parent woman her kinds and no paternity leave');
select throws_ok(
  $$ select * from public.statutory_leave_check('00000000-0000-4000-d000-000000000911', '2031-04-02', 'paternity_leave', null) $$,
  '42501', null, 'the check behind the picker is not callable from the API');
select is((select count(*) from public.employee_personal_details), 0::bigint, 'the timekeeper still reads no personal details');
reset role;

-- Each paternity day waits as a day request and holds the cutoff back.
select set_config('request.jwt.claims', '', true);
select ok(public.attendance_is_day_request('paternity_leave'), 'paternity leave makes a day request');
select is(
  (select waiting from public.waiting_requests('00000000-0000-4000-c000-000000000911') where employee_id = '00000000-0000-4000-d000-000000000911'),
  7, 'the 7 paternity days wait for a decision');
select ok(public.attendance_is_day_request('solo_parent_leave'), 'solo parent leave makes a day request');
select is(
  (select waiting from public.waiting_requests('00000000-0000-4000-c000-000000000911') where employee_id = '00000000-0000-4000-d000-000000000915'),
  7, 'the 7 solo parent days in the cutoff wait for a decision');
select ok(public.attendance_is_day_request('vawc_leave'), 'Confidential leave makes a day request');
select ok(public.attendance_is_day_request('special_leave_women'), 'special leave for women makes a day request');
select ok(public.attendance_is_day_request('maternity_leave_allocation'), 'the maternity leave allocation makes a day request');

select * from finish();
rollback;
