-- Movements (INV-15): every item's movement lines read with the same names and text as the stock card,
-- so the lines also carry the item's size, the supplier, the proof of purchase and the photo.
-- A return carries its receipt's supplier and proof, or its release's job order number and employee.
drop function public.inventory_report_lines(date, date, text);
create function public.inventory_report_lines(p_from date default null, p_to date default null, p_job_order text default null)
returns table (
  line_id uuid, movement_id uuid, kind public.inventory_movement_kind, moved_on date, recorded_at timestamptz,
  item_id uuid, item text, size text, unit text, quantity numeric, supplier text, proof_kind public.inventory_proof_kind,
  proof_number text, photo_path text, recorded_by text, employee text, job_order_number text, reason text
)
language sql stable security definer set search_path = '' as $$
  select l.id, m.id, m.kind, m.moved_on, m.recorded_at, i.id, i.name, i.size, i.unit,
    case when m.kind in ('Release', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end,
    s.name, coalesce(m.proof_kind, src.proof_kind), coalesce(m.proof_number, src.proof_number), m.photo_path,
    a.display_name, e.first_name || ' ' || e.last_name, coalesce(m.job_order_number, src.job_order_number), m.reason
  from public.inventory_movement_lines l
  join public.inventory_movements m on m.id = l.movement_id
  join public.inventory_items i on i.id = l.item_id
  left join public.inventory_movements src on src.id = m.linked_id
  left join public.inventory_suppliers s on s.id = coalesce(m.supplier_id, src.supplier_id)
  left join public.admin_accounts a on a.user_id = m.recorded_by
  left join public.employees e on e.id = coalesce(m.employee_id, src.employee_id)
  where public.has_permission('inventory', 'view')
    and (p_from is null or m.moved_on >= p_from)
    and (p_to is null or m.moved_on <= p_to)
    and (p_job_order is null or lower(coalesce(m.job_order_number, src.job_order_number)) = lower(btrim(p_job_order)));
$$;
revoke execute on function public.inventory_report_lines from public, anon;
grant execute on function public.inventory_report_lines to authenticated;
