-- INV-14: only Inventory Approve sets an item's reorder level and lead time.
begin;
select plan(8);

-- 'editor' is the starter Admin with View and Edit; 'approver' a new account with View and Approve.
create function pg_temp.act_as(p_who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', current_setting('test.' || p_who), 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
end;
$$;

insert into public.inventory_items (id, category_id, name, unit, archived_at)
  select v.id, c.id, v.name, 'piece', v.archived from public.inventory_categories c,
    (values ('00000000-0000-4000-c4a0-000000000001'::uuid, 'Reorder test bolt', null::timestamptz),
            ('00000000-0000-4000-c4a0-000000000002', 'Reorder test nut', now())) v(id, name, archived)
  where c.name = 'Bolts';

select set_config('test.editor', (select a.user_id::text from public.admin_accounts a join public.roles r on a.role_id = r.id
  where a.email = 'admin-test@example.test' and a.archived_at is null order by a.user_id limit 1), true);
select set_config('test.approver', 'c4a00000-0000-4000-a000-000000000001', true);
insert into auth.users (id, email, aud, role) values (current_setting('test.approver')::uuid, 'reorder@example.test', 'authenticated', 'authenticated');
insert into public.admin_accounts (user_id, email, display_name, role_id)
  select current_setting('test.approver')::uuid, 'reorder@example.test', 'Reorder approver', role_id from public.admin_accounts
  where user_id = current_setting('test.editor')::uuid;
insert into public.permission_grants (user_id, module, action) values
  (current_setting('test.editor')::uuid, 'inventory', 'view'), (current_setting('test.editor')::uuid, 'inventory', 'edit'),
  (current_setting('test.approver')::uuid, 'inventory', 'view'), (current_setting('test.approver')::uuid, 'inventory', 'approve');

select is((select lead_time_days from public.inventory_items where id = '00000000-0000-4000-c4a0-000000000001'), 7::smallint,
  'a new item has a lead time of 7 days and no reorder level');

select pg_temp.act_as('editor');
select throws_ok($$select public.inventory_set_reorder('00000000-0000-4000-c4a0-000000000001', 20, 5::smallint)$$,
  '42501', null, 'Inventory Edit cannot set reorder fields');
select throws_ok($$update public.inventory_items set reorder_level = 20 where id = '00000000-0000-4000-c4a0-000000000001'$$,
  '42501', null, 'nor update the columns directly');
reset role;

select pg_temp.act_as('approver');
select lives_ok($$select public.inventory_set_reorder('00000000-0000-4000-c4a0-000000000001', 20, 5::smallint)$$,
  'Inventory Approve sets them');
select results_eq($$select reorder_level, lead_time_days from public.inventory_items where id = '00000000-0000-4000-c4a0-000000000001'$$,
  $$values (20.00::numeric(12, 2), 5::smallint)$$, 'and they are saved');
select lives_ok($$select public.inventory_set_reorder('00000000-0000-4000-c4a0-000000000001', null, 7::smallint)$$,
  'a blank level clears it');
select throws_ok($$select public.inventory_set_reorder('00000000-0000-4000-c4a0-000000000001', -1, 7::smallint)$$,
  '23514', null, 'a level below 0 is refused');
select throws_ok($$select public.inventory_set_reorder('00000000-0000-4000-c4a0-000000000002', 5, 7::smallint)$$,
  '23514', null, 'an archived item is refused');
reset role;

select * from finish();
rollback;
