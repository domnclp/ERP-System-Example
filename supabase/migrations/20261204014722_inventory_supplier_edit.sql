-- INV-5, INV-16: Inventory Edit edits a supplier's name, address, phone number and contact person,
-- under the existing edit policy. The unique name index refuses a name another supplier has, and
-- inventory_suppliers_keep_address refuses clearing a filled address.
grant update (name, address, phone, contact_person) on public.inventory_suppliers to authenticated;
