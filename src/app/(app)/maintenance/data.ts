import "server-only";
import type { Equipment, EquipmentHistory, Receipt, Service } from "@/lib/maintenance";
import { selectAll } from "@/lib/select-all";
import { createClient } from "@/lib/supabase/server";

export async function loadEquipment(): Promise<Equipment[]> {
  const db = await createClient();
  const { data, error } = await selectAll((from, to) => db.rpc("maintenance_list").order("id").range(from, to));
  if (error) throw error;

  return data.map((row) => ({
    id: row.id, name: row.name, category: row.category, model: row.model, identifier: row.identifier,
    location: row.location, due: row.next_due, photoPath: row.photo_path, unavailable: row.out_of_service,
    archived: Boolean(row.archived_at), needsRepair: row.needs_repair, lastRepair: row.last_repair,
    fuel: row.fuel_type, latestKm: row.latest_km, nextKm: row.next_due_km, lastPmsKm: row.last_pms_km,
  }));
}

export async function loadEquipmentHistory(id: string): Promise<EquipmentHistory> {
  const db = await createClient();
  const [problems, service, files, checks] = await Promise.all([
    selectAll((from, to) => db.from("maintenance_problems").select("id, description, service_id, close_reason")
      .eq("equipment_id", id).order("reported_at", { ascending: false }).order("id").range(from, to)),
    selectAll((from, to) => db.from("maintenance_service").select("id, work, completed_on, description, shop, cost, odometer_km, pms_km")
      .eq("equipment_id", id).order("completed_on", { ascending: false }).order("id").range(from, to)),
    selectAll((from, to) => db.from("maintenance_receipts").select("id, name, file_path, service_id, maintenance_service!inner(equipment_id)")
      .eq("maintenance_service.equipment_id", id).order("id").range(from, to)),
    selectAll((from, to) => db.from("maintenance_checklist").select("service_id, position, task, action, mark, problem_id, maintenance_service!inner(equipment_id)")
      .eq("maintenance_service.equipment_id", id).order("service_id").order("position").range(from, to)),
  ]);
  if (problems.error || service.error || files.error || checks.error) throw problems.error ?? service.error ?? files.error ?? checks.error;

  const checklists = new Map<string, Service["checklist"]>();
  for (const row of checks.data) {
    const list = checklists.get(row.service_id) ?? [];
    list.push({ position: row.position, task: row.task, action: row.action as Service["checklist"][number]["action"], mark: row.mark, problem: row.problem_id });
    checklists.set(row.service_id, list);
  }

  const receipts = new Map<string, Receipt[]>();
  for (const file of files.data) {
    const list = receipts.get(file.service_id) ?? [];
    list.push({ id: file.id, name: file.name, path: file.file_path });
    receipts.set(file.service_id, list);
  }
  return {
    problems: problems.data.map((p) => ({ id: p.id, description: p.description, closed: p.service_id ? "Repair completed" : p.close_reason })),
    service: service.data.map((s) => ({
      id: s.id, type: s.work, date: s.completed_on, description: s.description, shop: s.shop,
      cost: s.cost === null ? null : String(s.cost), km: s.odometer_km, pmsKm: s.pms_km,
      checklist: checklists.get(s.id) ?? [], receipts: receipts.get(s.id) ?? [],
    })),
  };
}
