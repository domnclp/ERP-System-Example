-- INV-8: the stock card returns each line's id, so long cards page by a unique key.
drop function public.inventory_stock_card(uuid);
create function public.inventory_stock_card(p_item uuid)
returns table (
  line_id uuid, movement_id uuid, kind public.inventory_movement_kind, moved_on date, recorded_at timestamptz,
  quantity numeric, line_total numeric, supplier text, proof_kind public.inventory_proof_kind,
  proof_number text, photo_path text, recorded_by text, employee text
)
language sql stable security definer set search_path = '' as $$
  select l.id, m.id, m.kind, m.moved_on, m.recorded_at,
    case when m.kind in ('Issue', 'Return to supplier', 'Write-off') then -l.quantity else l.quantity end,
    l.line_total, s.name, m.proof_kind, m.proof_number, m.photo_path, a.display_name,
    e.first_name || ' ' || e.last_name
  from public.inventory_movement_lines l
  join public.inventory_movements m on m.id = l.movement_id
  left join public.inventory_suppliers s on s.id = m.supplier_id
  left join public.admin_accounts a on a.user_id = m.recorded_by
  left join public.employees e on e.id = m.employee_id
  where l.item_id = p_item and public.has_permission('inventory', 'view');
$$;
revoke execute on function public.inventory_stock_card from public, anon;
grant execute on function public.inventory_stock_card to authenticated;
