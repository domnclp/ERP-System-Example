-- Fixed pay (PAY-28): a switch never changes a cutoff past Open.
-- A new switch starts after the latest cutoff that's In review, approved or
-- locked, even when an earlier cutoff is still Open. A switch can't be removed
-- while a cutoff it pays is In review: its payroll is being checked.

create or replace function public.pay_basis_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.archived_at is not null then
    return new;
  end if;
  if coalesce(auth.jwt() ->> 'role', '') = 'authenticated' and (
       (new.start_date <= (select max(c.period_end) from public.cutoffs c where c.archived_at is null)
        and not exists (
          select 1 from public.cutoffs c
          where c.archived_at is null and c.status = 'open' and c.period_start = new.start_date
        ))
       or new.start_date <= (select max(c.period_end) from public.cutoffs c where c.archived_at is null and c.status <> 'open')
     ) then
    raise exception 'A switch starts on the first day of an open cutoff, or after the last cutoff ends.' using errcode = '23514';
  end if;
  if new.basis = 'fixed'
     and (select e.employment_type from public.employees e where e.id = new.employee_id) <> 'regular' then
    raise exception 'Only a regular employee can be on fixed pay.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.pay_basis_append_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  in_review text;
begin
  if (to_jsonb(new) - 'archived_at' - 'updated_at') <> (to_jsonb(old) - 'archived_at' - 'updated_at') then
    raise exception 'A saved switch can''t be changed. Remove it and add a new one.' using errcode = '42501';
  end if;
  if old.archived_at is not null and new.archived_at is null then
    raise exception 'A removed switch stays removed. Add a new one instead.' using errcode = '42501';
  end if;
  if old.archived_at is null and new.archived_at is not null then
    if exists (
      select 1 from public.payslips p
      join public.cutoffs c on c.id = p.cutoff_id
      where p.employee_id = old.employee_id and p.archived_at is null and c.archived_at is null
        and c.status in ('approved', 'locked') and c.period_start >= old.start_date
        and not exists (
          select 1 from public.employee_pay_basis r
          where r.employee_id = old.employee_id and r.archived_at is null and r.id <> old.id
            and r.start_date > old.start_date and r.start_date <= c.period_start
        )
    ) then
      raise exception 'This switch was used on an approved payslip, so it stays.' using errcode = '23514';
    end if;
    select public.period_label(c.period_start, c.period_end) into in_review
      from public.cutoffs c
      where c.archived_at is null and c.status = 'in_review' and c.period_start >= old.start_date
        and not exists (
          select 1 from public.employee_pay_basis r
          where r.employee_id = old.employee_id and r.archived_at is null and r.id <> old.id
            and r.start_date > old.start_date and r.start_date <= c.period_start
        )
      order by c.period_start
      limit 1;
    if in_review is not null then
      raise exception 'Send % back to Open before removing this switch.', in_review using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.pay_basis_rules(), public.pay_basis_append_only() from public, anon, authenticated;
