-- The decision RPC checks Payroll Approve and limits what it can write.
-- The ordinary attendance write path still requires Edit or Delete.
create function public.attendance_edit_or_decide()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then
    return new;
  end if;
  if current_user = 'postgres' and new.day_decision is distinct from old.day_decision
     and public.has_permission('payroll', 'approve') then
    return new;
  end if;
  if (old.archived_at is null) <> (new.archived_at is null) and not public.has_permission('payroll', 'delete') then
    raise exception 'You don''t have permission to archive this.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at')
     and not public.has_permission('payroll', 'edit') then
    raise exception 'You don''t have permission to edit this.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger attendance_days_guard on public.attendance_days;
create trigger attendance_days_guard before update on public.attendance_days
  for each row execute function public.attendance_edit_or_decide();
