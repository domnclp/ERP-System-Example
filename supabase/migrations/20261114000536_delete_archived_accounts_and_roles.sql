-- REC-1, ACC-5, ACC-10 (adr/0003): the Super Admin can delete an archived
-- account or role that was never used. Anything that still refers to it
-- refuses the delete, so it stays archived.

-- An account is deleted with its sign-in (Supabase Auth deletes the auth user),
-- and its extra permissions and theme go with it.
alter table public.admin_accounts
  drop constraint admin_accounts_user_id_fkey,
  add constraint admin_accounts_user_id_fkey foreign key (user_id) references auth.users (id) on delete cascade;
alter table public.permission_grants
  drop constraint permission_grants_user_id_fkey,
  add constraint permission_grants_user_id_fkey foreign key (user_id) references public.admin_accounts (user_id) on delete cascade;
alter table public.admin_preferences
  drop constraint admin_preferences_user_id_fkey,
  add constraint admin_preferences_user_id_fkey foreign key (user_id) references auth.users (id) on delete cascade;

-- Only an archived account can be deleted, however the delete arrives.
create function public.delete_archived_account_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.archived_at is null then
    raise exception 'Archive the account before deleting it.' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger admin_accounts_delete_archived_only before delete on public.admin_accounts
  for each row execute function public.delete_archived_account_only();

-- Archived accounts that something still refers to: a row they entered,
-- checked, decided or created, or the Employer's signatures. It reads every
-- foreign key to the account, so a column added later counts too.
create function public.archived_accounts_in_use()
returns setof uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  ref record;
begin
  if not public.is_super_admin() then
    return;
  end if;
  for ref in
    select c.conrelid::regclass as tbl, a.attname as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f'
      and c.confdeltype <> 'c'
      and c.connamespace = 'public'::regnamespace
      and c.confrelid in ('auth.users'::regclass, 'public.admin_accounts'::regclass)
  loop
    return query execute format(
      'select distinct t.%1$I from %2$s t join public.admin_accounts a on a.user_id = t.%1$I where a.archived_at is not null',
      ref.col, ref.tbl);
  end loop;
end;
$$;

revoke execute on function public.archived_accounts_in_use() from public, anon;
grant execute on function public.archived_accounts_in_use() to authenticated;

-- An archived role can be deleted by the Super Admin. An account that holds
-- it, archived or not, refuses the delete; its ticked permissions go with it.
-- The Super Admin role is never archived, so it can't be deleted.
grant delete on public.roles to authenticated;
create policy "delete archived with super admin" on public.roles for delete to authenticated
  using (public.is_super_admin() and archived_at is not null);
