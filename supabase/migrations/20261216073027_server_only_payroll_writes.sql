-- Only the server writes payroll amounts (security week ticket 09, adr/0001).
-- 1. Signed-in users can't archive payslips either. Only approve_cutoff and
--    cutoff_status_rules (security definer) set them aside.
-- 2. approve_cutoff puts the caller's claims back before it returns, so nothing
--    later in the transaction runs as the approver.
-- 3. Pay 13th month (PAY-8) goes through the server like approval: the server
--    works the amounts out, checks Payroll Approve through the admin's session,
--    then calls pay_thirteenth_month with the secret key.

drop policy "archive with payroll.approve" on public.payslips;
revoke update on public.payslips from authenticated;

create or replace function public.approve_cutoff(p_cutoff_id uuid, p_payslips jsonb, p_approved_by uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  caller_claims text := current_setting('request.jwt.claims', true);
begin
  -- The server checked p_approved_by's session, its authenticator step
  -- included. These claims name them as the actor to has_permission, the
  -- payslips' saved_by, cutoff_events and the audit log, until the end.
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_approved_by, 'role', 'service_role', 'aal', 'aal2')::text, true);
  if p_approved_by is null or not public.has_permission('payroll', 'approve') then
    raise exception 'Approving payroll needs Payroll Approve.' using errcode = '42501';
  end if;

  perform 1 from public.cutoffs
  where id = p_cutoff_id and archived_at is null and status = 'in_review'
  for update;
  if not found then
    raise exception 'Only a cutoff in review can be approved.' using errcode = '23514';
  end if;

  update public.payslips set archived_at = now()
  where cutoff_id = p_cutoff_id and archived_at is null;

  insert into public.payslips (cutoff_id, employee_id, lines, gross, net)
  select p_cutoff_id, employee_id, lines, gross, net
  from jsonb_to_recordset(p_payslips) as p(employee_id uuid, lines jsonb, gross numeric, net numeric);

  update public.cutoffs set status = 'approved', status_note = null
  where id = p_cutoff_id;

  perform set_config('request.jwt.claims', coalesce(caller_claims, ''), true);
end;
$$;

drop policy "pay with payroll.approve" on public.thirteenth_month_payments;
revoke insert on public.thirteenth_month_payments from authenticated;

-- Saves the year's 13th-month payments as p_paid_by. Returns how many it saved.
create function public.pay_thirteenth_month(p_year int, p_payments jsonb, p_paid_by uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  caller_claims text := current_setting('request.jwt.claims', true);
  saved integer;
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_paid_by, 'role', 'service_role', 'aal', 'aal2')::text, true);
  if p_paid_by is null or not public.has_permission('payroll', 'approve') then
    raise exception 'Paying the 13th month needs Payroll Approve.' using errcode = '42501';
  end if;

  insert into public.thirteenth_month_payments (year, employee_id, basic_pay, estimated_days, daily_rate, amount, saved_by)
  select p_year, employee_id, basic_pay, estimated_days, daily_rate, amount, p_paid_by
  from jsonb_to_recordset(p_payments)
    as p(employee_id uuid, basic_pay numeric, estimated_days int, daily_rate numeric, amount numeric);
  get diagnostics saved = row_count;

  perform set_config('request.jwt.claims', coalesce(caller_claims, ''), true);
  return saved;
end;
$$;

revoke execute on function public.pay_thirteenth_month(int, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.pay_thirteenth_month(int, jsonb, uuid) to service_role;
