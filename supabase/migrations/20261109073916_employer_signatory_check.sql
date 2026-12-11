-- Each signature checked on its own: a newly picked Approved by or Prepared by
-- must be a live admin, even one who already holds the other signature. An
-- admin archived after being picked can stay (they just drop off payslips).
create or replace function public.employer_signatories_live()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  archived boolean;
begin
  select exists (
    select 1 from public.admin_accounts a
    where a.archived_at is not null
      and ((new.approved_by is distinct from old.approved_by and a.user_id = new.approved_by)
        or (new.prepared_by is distinct from old.prepared_by and a.user_id = new.prepared_by))
  ) into archived;
  if archived then
    raise exception 'Choose an admin whose account isn''t archived.' using errcode = '23514';
  end if;
  return new;
end;
$$;
