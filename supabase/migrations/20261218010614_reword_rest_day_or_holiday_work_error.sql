-- ATT-9: the error names the request by its glossary term, rest day or holiday work.
-- Same function as in 20261125081627_attendance_module.sql; only the message changes.
CREATE OR REPLACE FUNCTION public.attendance_rest_day_result()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.status <> 'rest_day' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'rest_day' and (new.work_date, new.employee_id) = (old.work_date, old.employee_id) then
    return new;
  end if;
  if tg_op = 'INSERT' and exists (
    select 1 from public.attendance_days d where d.id = new.id and d.status = 'rest_day'
      and (d.work_date, d.employee_id) = (new.work_date, new.employee_id)
  ) then
    return new;
  end if;
  if tg_op = 'UPDATE' and current_user = 'postgres' and public.has_permission('attendance', 'approve')
     and new.day_decision = 'rejected' and new.day_request_off then
    return new;
  end if;
  raise exception 'Reject the rest day or holiday work request to restore a rest day.' using errcode = '42501';
end;
$function$
;
