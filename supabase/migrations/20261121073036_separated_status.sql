-- Resigned becomes Separated: the job ended for any reason, resignation,
-- dismissal, AWOL, end of contract or retirement (REC-5, final-pay ticket 01).
-- Existing rows keep their status under the new name.
alter type public.employee_status rename value 'resigned' to 'separated';

-- Functions that named the old value, redefined unchanged apart from it.

create or replace function public.cutoff_review_minimum_wage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  minimum numeric;
  below text;
begin
  if not (old.status = 'open' and new.status = 'in_review') then
    return new;
  end if;
  minimum := public.minimum_wage_on(new.period_end);
  if minimum is null then
    return new;
  end if;
  select string_agg(e.first_name || ' ' || e.last_name, ', ' order by e.last_name, e.first_name) into below
    from public.employees e
    where e.archived_at is null and e.status <> 'separated'
      and public.rate_on(e.id, new.period_end) < minimum;
  if below is not null then
    raise exception 'Raise these employees to the ₱% minimum wage first: %.', to_char(minimum, 'FM999,999,990.00'), below
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.employee_archive_keeps_pay()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.archived_at is not null or new.archived_at is null then
    return new;
  end if;
  if exists (
    select 1 from public.attendance_days a
    join public.cutoffs c on a.work_date between c.period_start and c.period_end
    where a.employee_id = new.id and a.archived_at is null
      and c.archived_at is null and c.status in ('open', 'in_review')
  ) or exists (
    select 1 from public.cash_advances b join public.cutoffs c on c.id = b.cutoff_id
    where b.employee_id = new.id and b.archived_at is null and c.status in ('open', 'in_review')
  ) or exists (
    select 1 from public.adjustments j join public.cutoffs c on c.id = j.cutoff_id
    where j.employee_id = new.id and j.archived_at is null and c.status in ('open', 'in_review')
  ) then
    raise exception 'They have pay in a cutoff that isn''t approved yet. Mark them Separated instead, and archive them once that cutoff is approved.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
