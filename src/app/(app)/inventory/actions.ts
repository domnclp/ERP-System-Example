"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { explainDbError, isId, typedValues, type FormResult } from "@/lib/forms";
import { itemLabel, lineTotal } from "@/lib/inventory";
import { createClient } from "@/lib/supabase/server";

const KNOWN_ERRORS = { inventory_items_name: "An item with this name and size is already saved. Pick it from the list." };
const quantity = /^\d{1,10}(\.\d{1,2})?$/;
// INV-5: a receipt line's quantity and price, typed for the whole line or for each unit.
const pricedLine = {
  quantity: z.string().trim().regex(quantity, "Enter each quantity with up to 2 decimals.").refine((q) => Number(q) > 0, "Enter a quantity above 0."),
  total: z.string().trim().regex(quantity, "Enter each price in pesos and centavos."),
  priceIs: z.enum(["total", "each"]),
};
const lineSchema = z.object({
  item: z.string(),
  name: z.string().trim(),
  size: z.string().trim(),
  category: z.string(),
  unit: z.string().trim(),
  ...pricedLine,
}).superRefine((l, ctx) => {
  if (isId(l.item)) return;
  if (!l.name || !isId(l.category) || !l.unit) ctx.addIssue({ code: "custom", message: "Choose an item, or give the new item a category and unit." });
  else if (l.name.length > 120 || l.size.length > 40 || l.unit.length > 40) ctx.addIssue({ code: "custom", message: "Keep item names under 120 characters, and sizes and units under 40." });
});
const RECEIPT_FIELDS = ["date", "supplier", "supplierAddress", "supplierPhone", "supplierContact", "proofKind", "proofNumber", "employee", "deliveredBy", "deliveredByName"] as const;
// Receive Items' fields that a receipt's Change form has too.
const receiptFields = {
  date: z.iso.date("Enter the receipt date."),
  proofKind: z.enum(["Sales invoice", "Official receipt", "Other receipt"], "Choose the proof of purchase."),
  proofNumber: z.string().trim().min(1, "Enter the proof of purchase number.").max(60, "Keep the number under 60 characters."),
  employee: z.string().refine(isId, "Choose who received the stock."),
  deliveredBy: z.string().refine((v) => v === "" || isId(v), "Choose who delivered the stock."),
  deliveredByName: z.string().trim().max(120, "Keep the delivery name under 120 characters."),
};
const receiptSchema = z.object({
  ...receiptFields,
  supplier: z.string().trim().min(1, "Enter the supplier.").max(120, "Keep the supplier under 120 characters."),
  // The database decides when the address is needed: a new supplier, or a saved one without one.
  supplierAddress: z.string().trim().max(200, "Keep the address under 200 characters."),
  supplierPhone: z.string().trim().max(40, "Keep the phone number under 40 characters."),
  supplierContact: z.string().trim().max(120, "Keep the contact person under 120 characters."),
});
const RECEIPT_ERRORS = {
  ...KNOWN_ERRORS,
  inventory_movements_photo_path_key: "This photo is already on another receipt. Choose the file again.",
};
// INV-5: a supplier detail's error shows under its field.
const SUPPLIER_FIELDS = { address: "supplierAddress", phone: "supplierPhone", "contact person": "supplierContact" };
function receiptError(message: string | undefined, values: Record<string, string>): FormResult {
  const field = Object.entries(SUPPLIER_FIELDS).find(([word]) => message?.includes(word))?.[1];
  return field && message ? { fields: { [field]: message }, values } : { error: message, values };
}

// INV-5: one receipt and its lines in one write function. The browser uploads the photo first.
export async function recordReceipt(id: string, photo: string, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, RECEIPT_FIELDS);
  const parsed = receiptSchema.safeParse(typed);
  if (!parsed.success) return receiptError(parsed.error.issues[0]?.message, typed);
  const column = (key: string) => formData.getAll(key).map(String);
  const items = column("item");
  if (!items.length) return { error: "Add at least one line.", values: typed };
  const lines = z.array(lineSchema).safeParse(items.map((item, i) => ({
    item, name: column("name")[i] ?? "", size: column("size")[i] ?? "", category: column("category")[i] ?? "", unit: column("unit")[i] ?? "",
    quantity: column("quantity")[i] ?? "", total: column("total")[i] ?? "", priceIs: column("priceIs")[i] || "total",
  })));
  if (!lines.success) return { error: lines.error.issues[0]?.message, values: typed };
  if (!isId(id) || !photo) return { error: "Attach a photo of the proof of purchase.", values: typed };

  const db = await createClient();
  const { error } = await db.rpc("inventory_record_receipt", {
    p_id: id, p_date: parsed.data.date, p_supplier: parsed.data.supplier,
    p_proof_kind: parsed.data.proofKind, p_proof_number: parsed.data.proofNumber, p_photo: photo, p_employee: parsed.data.employee,
    p_delivered_by: parsed.data.deliveredBy || undefined, p_delivered_by_name: parsed.data.deliveredByName || undefined,
    p_supplier_address: parsed.data.supplierAddress || undefined, p_supplier_phone: parsed.data.supplierPhone || undefined,
    p_supplier_contact: parsed.data.supplierContact || undefined,
    p_lines: lines.data.map((l) => ({ ...l, total: lineTotal(l.total, l.quantity, l.priceIs) })).map((l) => isId(l.item)
      ? { item: l.item, quantity: l.quantity, total: l.total }
      : { name: l.name, size: l.size, category: l.category, unit: l.unit, quantity: l.quantity, total: l.total }),
  });
  if (error) return receiptError(explainDbError(error, "record receipts", RECEIPT_ERRORS), typed);

  revalidatePath("/inventory", "layout");
  return { ok: "Receipt saved." };
}

const CHANGE_RECEIPT_FIELDS = ["date", "supplier", "proofKind", "proofNumber", "employee", "deliveredBy", "deliveredByName"] as const;
const changeReceiptSchema = z.object({ ...receiptFields, supplier: z.string().refine(isId, "Choose the supplier.") });
const changedLine = z.object({ id: z.string().refine(isId, "Refresh the page and try again."), item: z.string().refine(isId, "Choose an item on every line."), ...pricedLine });
// INV-9: a line removed on the Change form. The database keeps at least one line.
const removedLines = (formData: FormData) => formData.getAll("removed").map(String).filter(isId).map((id) => ({ id, remove: true }));

// INV-9: Inventory Edit changes a saved receipt; only what changed is written. A new photo is uploaded
// first; null keeps the old one. The database refuses a locked date or quantity and every rule Receive Items has.
export async function changeReceipt(id: string, photo: string | null, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, CHANGE_RECEIPT_FIELDS);
  const parsed = changeReceiptSchema.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed };
  const column = (key: string) => formData.getAll(key).map(String);
  const lines = z.array(changedLine).safeParse(column("line").map((line, i) => ({
    id: line, item: column("item")[i] ?? "", quantity: column("quantity")[i] ?? "", total: column("total")[i] ?? "", priceIs: column("priceIs")[i] || "total",
  })));
  if (!lines.success) return { error: lines.error.issues[0]?.message, values: typed };
  if (!isId(id)) return { error: "Refresh the page and try again.", values: typed };

  const db = await createClient();
  const { error } = await db.rpc("inventory_change_movement", {
    p_id: id, p_date: parsed.data.date, p_supplier: parsed.data.supplier, p_proof_kind: parsed.data.proofKind,
    // The generated types mark every argument as text; a receipt has no job order, and null keeps the photo.
    p_proof_number: parsed.data.proofNumber, p_job_order: "", p_photo: photo as string, p_employee: parsed.data.employee,
    p_delivered_by: parsed.data.deliveredBy || undefined, p_delivered_by_name: parsed.data.deliveredByName || undefined,
    p_lines: [...lines.data.map((l) => ({ id: l.id, item: l.item, quantity: l.quantity, total: lineTotal(l.total, l.quantity, l.priceIs) })), ...removedLines(formData)],
  });
  if (error) return { error: explainDbError(error, "change receipts", RECEIPT_ERRORS), values: typed };

  revalidatePath("/inventory", "layout");
  return { ok: "Receipt changed." };
}

const CHANGE_FIELDS = ["date", "employee", "jobOrder", "reason"] as const;
// A release posts taken by and, in Materials, the job order; a return or write-off posts the reason.
const changeSchema = z.object({
  date: z.iso.date("Enter the date."),
  employee: z.string().refine((v) => v === "" || isId(v), "Choose who took the stock."),
  jobOrder: z.string().trim().max(60, "Keep the job order number under 60 characters."),
  reason: z.string().trim().max(200, "Keep the reason under 200 characters."),
});
const changedQuantity = z.object({
  id: z.string().refine(isId, "Refresh the page and try again."), item: z.string().refine(isId, "Choose an item on every line."), quantity: pricedLine.quantity,
});

// INV-9: Inventory Edit changes a saved release, return or write-off; only what changed is written. A new photo
// is uploaded first; null keeps the old one. The database applies Release Items' and the return and write-off
// rules by kind, and refuses a locked date or quantity.
export async function changeMovement(id: string, photo: string | null, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, CHANGE_FIELDS);
  const parsed = changeSchema.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed };
  const column = (key: string) => formData.getAll(key).map(String);
  const lines = z.array(changedQuantity).safeParse(column("line").map((id, i) => ({ id, item: column("item")[i] ?? "", quantity: column("quantity")[i] ?? "" })));
  if (!lines.success) return { error: lines.error.issues[0]?.message, values: typed };
  if (!isId(id)) return { error: "Refresh the page and try again.", values: typed };

  const db = await createClient();
  const { error } = await db.rpc("inventory_change_movement", {
    // The generated types mark every argument as text; a return or write-off has no employee, and null keeps the photo.
    p_id: id, p_date: parsed.data.date, p_employee: (parsed.data.employee || null) as string, p_job_order: parsed.data.jobOrder,
    p_proof_number: "", p_photo: photo as string, p_reason: parsed.data.reason, p_lines: [...lines.data, ...removedLines(formData)],
  });
  if (error) return { error: explainDbError(error, "change movements", { inventory_movements_photo_path_key: "This photo is already on another movement. Choose the file again." }), values: typed };

  revalidatePath("/inventory", "layout");
  return { ok: "Changed." };
}

// INV-7, INV-9: Inventory Edit cancels a movement recorded by mistake. The database refuses a count's adjustment,
// a linked return, the count lock and a balance below 0, and logs the cancel.
export async function cancelMovement(id: string, reason: string): Promise<FormResult> {
  if (typeof reason !== "string") return { error: "Refresh the page and try again." };
  const why = reason.trim();
  if (!why) return { error: "Enter why this is cancelled." };
  if (why.length > 200) return { error: "Keep the reason under 200 characters." };
  if (!isId(id)) return { error: "Refresh the page and try again." };
  const db = await createClient();
  const { error } = await db.rpc("inventory_cancel_movement", { p_id: id, p_reason: why });
  if (error) return { error: explainDbError(error, "cancel movements") };

  revalidatePath("/inventory", "layout");
  return { ok: "Cancelled." };
}

const RELEASE_FIELDS = ["date", "stockroom", "employee", "jobOrder"] as const;
const releaseSchema = z.object({
  date: z.iso.date("Enter the release date."),
  stockroom: z.enum(["Office", "Materials"], "Choose the stockroom."),
  employee: z.string().refine(isId, "Choose who took the stock."),
  jobOrder: z.string().trim().max(60, "Keep the job order number under 60 characters."),
}).refine((i) => i.stockroom === "Office" || i.jobOrder, "Enter the job order number.");
const releaseLine = z.object({
  item: z.string().refine(isId, "Choose a saved item on every line."),
  quantity: z.string().trim().regex(quantity, "Enter each quantity with up to 2 decimals.").refine((q) => Number(q) > 0, "Enter a quantity above 0."),
});

// INV-6: one release and its lines in one write function. The optional slip photo is uploaded first.
export async function recordRelease(id: string, photo: string | null, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, RELEASE_FIELDS);
  const parsed = releaseSchema.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed };
  const quantities = formData.getAll("quantity").map(String);
  const items = formData.getAll("item").map(String);
  if (!items.length) return { error: "Add at least one line.", values: typed };
  const lines = z.array(releaseLine).safeParse(items.map((item, i) => ({ item, quantity: quantities[i] ?? "" })));
  if (!lines.success) return { error: lines.error.issues[0]?.message, values: typed };
  if (!isId(id)) return { error: "Refresh the page and try again.", values: typed };

  const db = await createClient();
  const { error } = await db.rpc("inventory_record_issue", {
    p_id: id, p_stockroom: parsed.data.stockroom, p_date: parsed.data.date, p_employee: parsed.data.employee,
    // The generated types mark every argument as text; null means no slip photo.
    p_job_order: parsed.data.jobOrder, p_photo: photo as string, p_lines: lines.data,
  });
  if (error) return { error: explainDbError(error, "record releases", { inventory_movements_photo_path_key: "This photo is already on another movement. Choose the file again." }), values: typed };

  revalidatePath("/inventory", "layout");
  return { ok: "Release saved." };
}

const returnSchema = z.object({
  date: z.iso.date("Enter the return date."),
  reason: z.string().trim().max(200, "Keep the reason under 200 characters."),
});
const returnLine = z.object({
  item: z.string().refine(isId, "Refresh the page and try again."),
  quantity: z.string().regex(quantity, "Enter each quantity with up to 2 decimals."),
});
// The guard triggers' own messages (too much returned, the dates, a balance below 0) already name the item and say what to fix.
const RETURN_ERRORS = { inventory_movements_photo_path_key: "This photo is already on another movement. Choose the file again." };

// INV-7: a return linked to its receipt (to supplier) or release (from job). Blank
// quantities are left out. The database checks each limit, the dates and every balance.
export async function recordReturn(id: string, linked: string, photo: string | null, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["date", "reason"]);
  const parsed = returnSchema.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed };
  const quantities = formData.getAll("quantity").map((q) => String(q).trim());
  const lines = z.array(returnLine).safeParse(formData.getAll("item").map(String)
    .map((item, i) => ({ item, quantity: quantities[i] ?? "" })).filter((l) => l.quantity && Number(l.quantity) !== 0));
  if (!lines.success) return { error: lines.error.issues[0]?.message, values: typed };
  if (!lines.data.length) return { error: "Enter a quantity for at least one item.", values: typed };
  if (!isId(id) || !isId(linked)) return { error: "Refresh the page and try again.", values: typed };

  const db = await createClient();
  const { data, error } = await db.rpc("inventory_record_return", {
    // The generated types mark every argument as text; null means no photo.
    p_id: id, p_linked: linked, p_date: parsed.data.date, p_reason: parsed.data.reason, p_photo: photo as string, p_lines: lines.data,
  });
  if (error) return { error: explainDbError(error, "record returns", RETURN_ERRORS), values: typed };

  revalidatePath("/inventory", "layout");
  return { ok: `${data} saved.` };
}

// INV-5: archive takes a supplier off the Receive Items list; restore brings it back.
export async function setSupplierArchived(id: string, archived: boolean): Promise<FormResult> {
  const what = archived ? "archive suppliers" : "restore suppliers";
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const db = await createClient();
  const { data, error } = await db.from("inventory_suppliers")
    .update({ archived_at: archived ? new Date().toISOString() : null }).eq("id", id).select("id");
  if (error) return { error: explainDbError(error, what, KNOWN_ERRORS), at: Date.now() };
  // Row security hides the row from a role without Inventory Edit, so nothing is updated and no error comes back.
  if (!data.length) return { error: `You don't have permission to ${what}.`, at: Date.now() };

  revalidatePath("/inventory", "layout");
  return { ok: archived ? "Archived." : "Restored.", at: Date.now() };
}

const SUPPLIER_EDIT_FIELDS = ["name", "address", "phone", "contactPerson"] as const;
// INV-5: the same limits as the supplier fields on Receive Items.
const supplierSchema = z.object({
  name: z.string().trim().min(1, "Enter the supplier's name.").max(120, "Keep the name under 120 characters."),
  address: z.string().trim().min(1, "Enter the supplier's address. A filled address can't be cleared.").max(200, "Keep the address under 200 characters."),
  phone: z.string().trim().max(40, "Keep the phone number under 40 characters."),
  contactPerson: z.string().trim().max(120, "Keep the contact person under 120 characters."),
});
const SUPPLIER_ERRORS = { inventory_suppliers_name: "Another supplier already has this name. Enter a different name." };

// INV-5, INV-16: Inventory Edit edits a supplier's details. Receipts link by id, so old ones show the change too.
export async function editSupplier(id: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, SUPPLIER_EDIT_FIELDS);
  const parsed = supplierSchema.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  if (!isId(id)) return { error: "Refresh the page and try again.", values: typed, at: Date.now() };
  const { name, address, phone, contactPerson } = parsed.data;
  const db = await createClient();
  const { data, error } = await db.from("inventory_suppliers")
    .update({ name, address, phone: phone || null, contact_person: contactPerson || null }).eq("id", id).select("id");
  if (error) return { error: explainDbError(error, "edit suppliers", SUPPLIER_ERRORS), values: typed, at: Date.now() };
  // Row security hides the row from a role without Inventory Edit, so nothing is updated and no error comes back.
  if (!data.length) return { error: "You don't have permission to edit suppliers.", values: typed, at: Date.now() };

  revalidatePath("/inventory", "layout");
  return { ok: "Saved.", at: Date.now() };
}

const ITEM_FIELDS = ["name", "size", "category", "unit"] as const;
// INV-4: the same limits as a new item on Receive Items.
const itemSchema = z.object({
  name: z.string().trim().min(1, "Enter the item's name.").max(120, "Keep the name under 120 characters."),
  size: z.string().trim().max(40, "Keep the size under 40 characters."),
  category: z.string().refine(isId, "Choose a category."),
  unit: z.string().trim().min(1, "Enter the unit.").max(40, "Keep the unit under 40 characters."),
});

// INV-4: Inventory Edit fixes an item's name, size, category and unit. The database refuses the unit, or a
// category in the other stockroom, after the first count or a release. Item edits keep no change log (REC-4).
export async function editItem(id: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ITEM_FIELDS);
  const fail = (error: string | undefined) => ({ error, values: typed, at: Date.now() });
  const parsed = itemSchema.safeParse(typed);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  if (!isId(id)) return fail("Refresh the page and try again.");
  const { name, size, category, unit } = parsed.data;
  const db = await createClient();
  const { data, error } = await db.from("inventory_items")
    .update({ name, size: size || null, category_id: category, unit }).eq("id", id).select("id");
  if (error) {
    return fail(explainDbError(error, "edit items", {
      inventory_items_name: `Another item is already called ${itemLabel({ name, size })}. Enter a different name or size.`,
    }));
  }
  // Row security hides the row from a role without Inventory Edit, so nothing is updated and no error comes back.
  if (!data.length) return fail("You don't have permission to edit items.");

  revalidatePath("/inventory", "layout");
  return { ok: "Saved.", at: Date.now() };
}

// INV-4, REC-1: Inventory Archive archives an item at 0 available stock with no count waiting, restores it,
// or deletes one on no movement line and no count (offered only on Archived items). The database checks each and says which rule refused it.
export async function setItemArchived(id: string, archived: boolean): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again." };
  const db = await createClient();
  const { error } = await db.rpc(archived ? "inventory_archive_item" : "inventory_restore_item", { p_item: id });
  if (error) return { error: explainDbError(error, archived ? "archive items" : "restore items") };
  revalidatePath("/inventory", "layout");
  return { ok: archived ? "Archived." : "Restored." };
}

export async function deleteItem(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again." };
  const db = await createClient();
  const { error } = await db.rpc("inventory_delete_item", { p_item: id });
  if (error) return { error: explainDbError(error, "delete items") };
  revalidatePath("/inventory", "layout");
  return { ok: "Deleted." };
}

const reorderSchema = z.object({
  level: z.string().trim().refine((v) => v === "" || quantity.test(v), "Enter a reorder level of 0 or more with up to 2 decimals, or leave it blank."),
});

// INV-14: Inventory Approve sets an item's reorder level; blank clears it.
export async function setReorderLevel(id: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["level"]);
  const fail = (error: string | undefined) => ({ error, values: typed, at: Date.now() });
  const parsed = reorderSchema.safeParse(typed);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  if (!isId(id)) return fail("Refresh the page and try again.");

  const db = await createClient();
  // The write function takes the lead time too. Nothing uses it, so it goes back unchanged.
  const item = await db.from("inventory_items").select("lead_time_days").eq("id", id).maybeSingle();
  if (item.error || !item.data) return fail("Refresh the page and try again.");
  const { level } = parsed.data;
  const { error } = await db.rpc("inventory_set_reorder", {
    // The generated types mark every argument as required; null clears the level.
    p_item: id, p_level: (level === "" ? null : Number(level)) as number, p_lead_time: item.data.lead_time_days,
  });
  if (error) return fail(explainDbError(error, "set reorder levels"));

  revalidatePath("/inventory", "layout");
  return { ok: level === "" ? "Reorder level cleared." : "Reorder level saved.", at: Date.now() };
}

const openingCostSchema = z.object({
  cost: z.string().trim().regex(quantity, "Enter the unit cost in pesos and centavos: 0 or more."),
});

// INV-12: Inventory Edit sets or changes an item's opening unit cost until the item has a receipt that isn't cancelled.
export async function setOpeningCost(id: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["cost"]);
  const fail = (error: string | undefined) => ({ error, values: typed, at: Date.now() });
  const parsed = openingCostSchema.safeParse(typed);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  if (!isId(id)) return fail("Refresh the page and try again.");

  const db = await createClient();
  const { error } = await db.rpc("inventory_set_opening_cost", { p_item: id, p_unit_cost: Number(parsed.data.cost) });
  if (error) return fail(explainDbError(error, "set opening unit costs"));

  revalidatePath("/inventory", "layout");
  return { ok: "Opening unit cost saved.", at: Date.now() };
}
