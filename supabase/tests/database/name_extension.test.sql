-- REC-5: the employee's name extension is optional, trimmed, at most 10
-- characters, and only Employees Edit changes it.
-- Run with:  npx supabase test db   (needs local data from `npm run db:reset`)
begin;
select plan(8);

create function pg_temp.act_as(p_email text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', (select id from auth.users where email = p_email), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

create temp table t as select (select id from public.employees where archived_at is null order by employee_no limit 1) as e;
grant select on t to authenticated;

select lives_ok($$ update public.employees set name_extension = 'III' where id = (select e from t) $$, 'an extension saves');
select lives_ok($$ update public.employees set name_extension = 'ABCDEFGHIJ' where id = (select e from t) $$, '10 characters save');
select throws_ok($$ update public.employees set name_extension = 'ABCDEFGHIJK' where id = (select e from t) $$,
  '23514', null, '11 characters are refused');
select throws_ok($$ update public.employees set name_extension = ' Jr.' where id = (select e from t) $$,
  '23514', null, 'untrimmed text is refused');
update public.employees set name_extension = 'Jr.' where id = (select e from t);

update public.admin_accounts set archived_at = null where email = 'admin-test@example.test';
insert into public.roles (id, name) values ('00000000-0000-4000-a000-0000000000e2', 'Extension (test)');
insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-0000000000e2', 'employees', 'view');
update public.admin_accounts set role_id = '00000000-0000-4000-a000-0000000000e2' where email = 'admin-test@example.test';

select pg_temp.act_as('admin-test@example.test');
update public.employees set name_extension = 'Sr.' where id = (select e from t);
reset role;
select set_config('request.jwt.claims', '', true);
select is((select name_extension from public.employees where id = (select e from t)), 'Jr.', 'Employees View can''t change it');

insert into public.role_permissions (role_id, module, action) values ('00000000-0000-4000-a000-0000000000e2', 'employees', 'edit');
select pg_temp.act_as('admin-test@example.test');
update public.employees set name_extension = 'Sr.' where id = (select e from t);
reset role;
select set_config('request.jwt.claims', '', true);
select is((select name_extension from public.employees where id = (select e from t)), 'Sr.', 'Employees Edit changes it');

-- Names the database builds put it after the last name.
select is((select subject from public.audit_log where table_name = 'employees' and record_id = (select e from t)::text order by happened_at desc, id desc limit 1),
  (select first_name || ' ' || last_name || ' Sr.' from public.employees where id = (select e from t)), 'the audit log names them with it');
select is(public.audit_label(to_jsonb((select e from t)::text)) #>> '{}',
  (select first_name || ' ' || last_name || ' Sr.' from public.employees where id = (select e from t)), 'and labels their id with it');

select * from finish();
rollback;
