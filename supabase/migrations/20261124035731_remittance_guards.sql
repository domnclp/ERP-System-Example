-- Three gaps in recorded remittances (PAY-21). A second cutoff with a recorded
-- remittance can't be sent back, so the amount paid stays the list's total. A
-- record stays on its agency and month, so moving it can't remove it. A note
-- keeps to 300 characters, as the form does.

alter table public.remittances
  add constraint remittances_note_length check (length(note) <= 300);

-- As in 20261124032621_remittances.sql, plus: an update can't move the record.
create or replace function public.remittance_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_day date := (new.month + interval '1 month - 1 day')::date;
begin
  if tg_op = 'UPDATE' and (new.id <> old.id or new.agency <> old.agency or new.month <> old.month or new.created_at <> old.created_at) then
    raise exception 'A remittance stays on its agency and month. Change its date paid, reference number or note.'
      using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.cutoffs c
    where c.pay_month = new.month and c.half = 'month_end'
      and c.archived_at is null and c.status in ('approved', 'locked')
  ) then
    raise exception 'Record %''s remittance once its second cutoff is approved.', to_char(new.month, 'FMMonth')
      using errcode = '23514';
  end if;
  if new.paid_on < last_day then
    raise exception 'The date paid can''t be before %, %.', public.month_day(last_day), extract(year from last_day)
      using errcode = '23514';
  end if;
  if new.paid_on > (now() at time zone 'Asia/Manila')::date then
    raise exception 'The date paid can''t be in the future.'
      using errcode = '23514';
  end if;
  new.reference_no := btrim(new.reference_no);
  new.note := nullif(btrim(new.note), '');
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

-- A month's second cutoff can't go back once a remittance for the month is
-- recorded: the agency was paid that list's total.
create function public.cutoff_keeps_remittances()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'approved' and new.status in ('open', 'in_review') and new.half = 'month_end'
     and exists (select 1 from public.remittances r where r.month = new.pay_month) then
    raise exception '%''s remittance is recorded, so its second cutoff can''t go back. Correct it with an adjustment on a later cutoff.',
      to_char(new.pay_month, 'FMMonth YYYY')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cutoffs_keep_remittances before update of status on public.cutoffs
  for each row execute function public.cutoff_keeps_remittances();
