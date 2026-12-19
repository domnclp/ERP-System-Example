"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { explainDbError, typedValues, type FormResult } from "@/lib/forms";
import { categories, fuelTypes, isVehicle, marks, pmsTasks, workTypes } from "@/lib/maintenance";
import { peso } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { loadEquipmentHistory } from "./data";

const uuid = z.uuid();
const optional = (max: number) => z.string().trim().max(max).transform((value) => value || null);
const date = z.union([z.iso.date(), z.literal("")]).transform((value) => value || null);
const photo = z.string().regex(/^photos\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/);
const receipt = z.string().regex(/^receipts\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/);
const km = z.union([z.literal(""), z.string().regex(/^\d{1,7}$/)]).transform((value) => (value === "" ? null : Number(value)));
const fuel = z.union([z.enum(fuelTypes), z.literal("")]).transform((value) => value || null);
const equipmentFields = ["name", "category", "model", "identifier", "location", "due", "fuel", "startKm", "nextKm"] as const;
const serviceFields = ["type", "date", "description", "shop", "cost", "due", "km", "nextKm", "pms", "fuel"] as const;
const description = z.string().trim().min(1).max(2000);
const equipmentSchema = z.object({
  name: z.string().trim().min(1).max(120), category: z.enum(categories),
  model: optional(120), identifier: optional(120), location: optional(120), due: date, fuel, startKm: km, nextKm: km,
});
const serviceSchema = z.object({
  type: z.enum(workTypes), date: z.iso.date(), description, shop: optional(120), due: date, km, nextKm: km, pms: km, fuel,
  cost: z.union([z.string().regex(/^\d{1,10}(\.\d{1,2})?$/), z.literal("")]),
});

const invalid = { error: "Check the fields and try again." };

// The generator marks all RPC inputs required and non-null. These SQL parameters accept null.
function sqlNullable<T>(value: T | null): T {
  return value as T;
}

function saved(error: { code?: string; message: string } | null, what: string): FormResult {
  if (error) return { error: explainDbError(error, what) };
  revalidatePath("/maintenance");
  return { ok: "Saved." };
}

export async function saveEquipment(id: string, create: boolean, form: FormData, path: string | null, changePhoto: boolean) {
  const parsed = equipmentSchema.safeParse(typedValues(form, equipmentFields));
  if (!uuid.safeParse(id).success || !parsed.success || !photo.nullable().safeParse(path).success || typeof create !== "boolean" || typeof changePhoto !== "boolean") return invalid;
  const e = parsed.data;
  const vehicle = isVehicle(e.category);
  if (vehicle && !e.fuel) return { error: "Choose the fuel type." };
  const db = await createClient();
  const { error } = await db.rpc("maintenance_save_equipment", {
    p_id: id, p_create: create, p_name: e.name, p_category: e.category, p_model: sqlNullable(e.model),
    p_identifier: sqlNullable(e.identifier), p_location: sqlNullable(e.location), p_due: sqlNullable(e.due),
    p_photo: sqlNullable(path), p_change_photo: changePhoto,
    p_fuel: sqlNullable(vehicle ? e.fuel : null), p_start_km: sqlNullable(vehicle ? e.startKm : null), p_next_km: sqlNullable(vehicle ? e.nextKm : null),
  });
  return saved(error, "save equipment");
}

export async function changeEquipmentPhoto(id: string, path: string | null) {
  if (!uuid.safeParse(id).success || !photo.nullable().safeParse(path).success) return invalid;
  const db = await createClient();
  const { error } = await db.rpc("maintenance_change_photo", { p_id: id, p_photo: sqlNullable(path) });
  return saved(error, "save the equipment photo");
}

export async function changeEquipmentState(id: string, state: "out" | "in" | "archive" | "restore") {
  if (!uuid.safeParse(id).success || !z.enum(["out", "in", "archive", "restore"]).safeParse(state).success) return invalid;
  const db = await createClient();
  const { error } = await db.rpc("maintenance_set_state", { p_id: id, p_state: state });
  return saved(error, "change equipment status");
}

export async function reportProblem(equipment: string, id: string, form: FormData) {
  const parsed = description.safeParse(typedValues(form, ["description"]).description);
  if (!uuid.safeParse(equipment).success || !uuid.safeParse(id).success || !parsed.success) return invalid;
  const db = await createClient();
  const { error } = await db.rpc("maintenance_report", { p_equipment: equipment, p_id: id, p_description: parsed.data });
  return saved(error, "report the problem");
}

export async function closeProblem(equipment: string, problem: string, form: FormData) {
  const parsed = description.safeParse(typedValues(form, ["reason"]).reason);
  if (!uuid.safeParse(equipment).success || !uuid.safeParse(problem).success || !parsed.success) return invalid;
  const db = await createClient();
  const { error } = await db.rpc("maintenance_close_report", { p_equipment: equipment, p_problem: problem, p_reason: parsed.data });
  return saved(error, "close the report");
}

export async function saveService(equipment: string, id: string, create: boolean, form: FormData) {
  const values = typedValues(form, serviceFields);
  const parsed = serviceSchema.safeParse({ ...values, type: create ? values.type : "Repair" });
  const fixed = uuid.array().safeParse(form.getAll("fixed"));
  if (!uuid.safeParse(equipment).success || !uuid.safeParse(id).success || !parsed.success || !fixed.success || typeof create !== "boolean") return invalid;
  const s = parsed.data;
  const checklist = create && s.pms !== null ? readMarks(form, s.fuel ? pmsTasks(s.fuel, s.pms) : []) : null;
  if (checklist && "error" in checklist) return checklist;
  const db = await createClient();
  const { error } = await db.rpc("maintenance_save_service", {
    p_equipment: equipment, p_id: id, p_create: create, p_work: s.type, p_date: s.date,
    p_description: s.description, p_shop: sqlNullable(s.shop), p_cost: sqlNullable(s.cost ? peso(s.cost).toNumber() : null),
    p_due: sqlNullable(s.due), p_change_due: form.has("due"), p_fixed: [...new Set(fixed.data)],
    p_km: sqlNullable(s.km), p_next_km: sqlNullable(s.nextKm), p_pms_km: sqlNullable(s.pms), p_fuel: sqlNullable(s.fuel),
    p_checklist: sqlNullable(checklist),
  });
  return saved(error, "save service");
}

const markSchema = z.enum(marks);

// MAINT-16 and MAINT-17. The tasks come from the schedule; the form sends only a mark per position.
function readMarks(form: FormData, tasks: { task: string; action: string }[]) {
  if (!tasks.length) return { error: "Choose a PMS mileage in steps of 5,000 km and the fuel type." };
  const rows = [];
  for (const [index, task] of tasks.entries()) {
    const row = readMark(form, index + 1);
    if (!row) return { error: "Mark every task, and describe each problem found." };
    rows.push({ ...task, ...row });
  }
  return rows;
}

function readMark(form: FormData, position: number) {
  const mark = markSchema.safeParse(form.get(`mark-${position}`));
  const problem = description.safeParse(form.get(`problem-${position}`));
  if (!mark.success) return null;
  return { position, mark: mark.data, problem: problem.success ? problem.data : null };
}

export async function correctChecklist(equipment: string, service: string, form: FormData) {
  const positions = [...form.keys()].flatMap((key) => /^mark-(\d{1,2})$/.exec(key)?.[1] ?? []).map(Number);
  const rows = positions.map((position) => readMark(form, position));
  if (!uuid.safeParse(equipment).success || !uuid.safeParse(service).success || !rows.length || rows.includes(null)) return invalid;
  const db = await createClient();
  const { error } = await db.rpc("maintenance_correct_checklist", { p_equipment: equipment, p_service: service, p_marks: rows });
  return saved(error, "correct the checklist");
}

export async function saveReceipts(equipment: string, service: string, replace: string | null, previous: string | null, files: unknown) {
  const parsed = z.array(z.object({ id: uuid, name: z.string().trim().min(1).max(255), path: receipt })).min(1).safeParse(files);
  if (!uuid.safeParse(equipment).success || !uuid.safeParse(service).success || !uuid.nullable().safeParse(replace).success
    || !receipt.nullable().safeParse(previous).success || !parsed.success) return invalid;
  const db = await createClient();
  const { error } = await db.rpc("maintenance_save_receipts", {
    p_equipment: equipment, p_service: service, p_replace: sqlNullable(replace), p_previous: sqlNullable(previous), p_files: parsed.data,
  });
  return saved(error, "save receipts");
}

export async function equipmentHistory(equipment: string) {
  if (!uuid.safeParse(equipment).success) return { error: "This equipment is unavailable." } as const;
  try {
    return { history: await loadEquipmentHistory(equipment) } as const;
  } catch {
    return { error: "Couldn't load equipment history. Try again." } as const;
  }
}
