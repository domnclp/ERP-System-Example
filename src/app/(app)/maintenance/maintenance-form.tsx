"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Close } from "@material-symbols-svg/react/w300";
import { btnPrimary, btnSecondary, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import {
  addMonths, categoryGroups, fileExtensions, fileSizeLimit, formatKm, fuelTypes, isVehicle, marks, nextPmsKm, photoTypes, pmsTasks,
  type Equipment, type EquipmentHistory, type FuelType, type Mark, type Receipt, type Service,
} from "@/lib/maintenance";
import { createClient } from "@/lib/supabase/client";
import { changeEquipmentPhoto, changeEquipmentState, closeProblem, correctChecklist, reportProblem, saveEquipment, saveReceipts, saveService } from "./actions";
import { EquipmentPhoto } from "./equipment-carousel";

const iconProps = { width: 16, height: 16, strokeWidth: 1.5, "aria-hidden": true } as const;
const field = input.replace("h-12", "h-10");
const stateByMode = {
  "Archive equipment": "archive", "Restore equipment": "restore", "Mark out of service": "out", "Put back in service": "in",
} as const;
type FormMode = keyof typeof stateByMode | "Add equipment" | "Edit equipment" | "Equipment photo" | "Report problem" | "Log service" | "Edit service" | "Close report" | "Attach receipts" | "Replace receipt" | "Correct checklist";
export type Edit = { mode: FormMode; entry?: Service; receipt?: Receipt; problem?: string; equipmentId?: string };
export type Access = { create: boolean; edit: boolean; archive: boolean };

function Modal({ children, title, close, pending }: { children: React.ReactNode; title: string; close: () => void; pending: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const focus = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (focus instanceof HTMLElement && focus.isConnected) focus.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="maintenance-modal-title"
      onCancel={(event) => { event.preventDefault(); if (!pending) close(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(33rem,calc(100%-2rem))] overflow-y-auto rounded-lg border border-hairline bg-surface p-5 text-ink shadow-float backdrop:bg-[#14213d]/45 sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-2">
        <h2 id="maintenance-modal-title" className="font-display text-2xl font-extrabold text-heading">{title}</h2>
        <button type="button" className={btnSecondary} onClick={close} disabled={pending} aria-label="Close form"><Close {...iconProps} /></button>
      </div>
      {children}
    </dialog>
  );
}

function FormField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid min-w-0 gap-1 text-sm font-medium text-ink"><span>{label}</span>{children}</label>;
}

export function CategoryOptions() {
  return categoryGroups.map((group) => (
    <optgroup key={group.label} label={group.label}>{group.categories.map((name) => <option key={name}>{name}</option>)}</optgroup>
  ));
}

const kmInput = { type: "number", min: 0, max: 9999999, step: 1, inputMode: "numeric" } as const;

// MAINT-16 and MAINT-17. A task linked to a problem keeps that problem, so it asks for no new description.
function MarkField({ position, label, mark, linked }: { position: number; label: string; mark?: Mark; linked?: boolean }) {
  const [value, setValue] = useState<Mark | "">(mark ?? "");
  return (
    <div className="grid gap-1.5 py-2 sm:grid-cols-[1fr_11rem] sm:items-center">
      <label htmlFor={`mark-${position}`} className="text-sm">{label}</label>
      <select id={`mark-${position}`} className={field} name={`mark-${position}`} value={value} onChange={(e) => setValue(e.target.value as Mark)} required>
        <option value="" disabled>Choose</option>
        {marks.map((name) => <option key={name}>{name}</option>)}
      </select>
      {value === "Found a problem" && !linked ? (
        <textarea aria-label={`Problem found: ${label}`} placeholder="What did the shop find?" className={`${input} h-auto min-h-16 py-2 sm:col-span-2`} name={`problem-${position}`} maxLength={2000} required />
      ) : null}
    </div>
  );
}

export function MaintenanceForm({ edit, item, history, today, close, onSaved }: {
  edit: Edit; item?: Equipment; history?: EquipmentHistory; today: string; close: () => void; onSaved: (id: string) => void;
}) {
  const { mode, entry, problem, receipt } = edit;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const recordId = useRef<string>(null);
  const uploads = useRef(new WeakMap<File, Receipt>());
  const photoInput = useRef<HTMLInputElement>(null);
  const receiptInput = useRef<HTMLInputElement>(null);

  async function upload(file: File, kind: "photos" | "receipts"): Promise<Receipt> {
    const cached = uploads.current.get(file);
    if (cached) return cached;
    const extension = fileExtensions[file.type as keyof typeof fileExtensions];
    if (!extension || (kind === "photos" && !photoTypes.includes(file.type)) || !file.size || file.size > fileSizeLimit) {
      throw new Error("Choose a supported file of 6 MB or less.");
    }
    const db = createClient();
    const { data: { user }, error } = await db.auth.getUser();
    if (error || !user) throw new Error("Sign in again before uploading a file.");
    const id = crypto.randomUUID();
    const path = `${kind}/${user.id}/${id}.${extension}`;
    const result = await db.storage.from("maintenance").upload(path, file, { contentType: file.type });
    if (result.error) throw new Error("Couldn't upload the file. Try again.");
    const saved = { id, name: file.name, path };
    uploads.current.set(file, saved);
    return saved;
  }

  async function save(form: FormData) {
    if (!recordId.current) recordId.current = crypto.randomUUID();
    const id = recordId.current;
    const equipmentId = item?.id ?? id;
    setError("");
    try {
      let result: FormResult;
      if (mode === "Add equipment" || mode === "Edit equipment" || mode === "Equipment photo") {
        const file = photoInput.current?.files?.[0];
        const savedPhoto = file ? await upload(file, "photos") : null;
        result = mode === "Equipment photo"
          ? !savedPhoto && !form.has("removePhoto") ? { ok: "Saved." } : await changeEquipmentPhoto(equipmentId, savedPhoto?.path ?? null)
          : await saveEquipment(equipmentId, mode === "Add equipment", form, savedPhoto?.path ?? null, !!file || form.has("removePhoto"));
      } else if (mode === "Report problem") {
        result = await reportProblem(equipmentId, id, form);
      } else if (mode === "Close report" && problem) {
        result = await closeProblem(equipmentId, problem, form);
      } else if (mode === "Correct checklist" && entry) {
        result = await correctChecklist(equipmentId, entry.id, form);
      } else if (mode === "Log service" || mode === "Edit service") {
        result = await saveService(equipmentId, entry?.id ?? id, mode === "Log service", form);
      } else if ((mode === "Attach receipts" || mode === "Replace receipt") && entry) {
        const files = [];
        for (const file of receiptInput.current?.files ?? []) files.push(await upload(file, "receipts"));
        result = await saveReceipts(equipmentId, entry.id, receipt?.id ?? null, receipt?.path ?? null, files);
      } else if (mode in stateByMode) {
        result = await changeEquipmentState(equipmentId, stateByMode[mode as keyof typeof stateByMode]);
      } else {
        result = { error: "This record is unavailable. Refresh the page." };
      }
      if (result.error) setError(result.error);
      else onSaved(equipmentId);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn't save the changes. Try again.");
    }
  }
  const problems = history?.problems.filter((problem) => !problem.closed) ?? [];
  const [type, setType] = useState<Service["type"]>(entry?.type ?? "Repair");
  const [changeDue, setChangeDue] = useState(false);
  const [newPhoto, setNewPhoto] = useState<File | null>(null);
  const equipment = mode === "Edit equipment" ? item : undefined;
  const [category, setCategory] = useState<string>(equipment?.category ?? "");
  const [reading, setReading] = useState(entry?.km?.toString() ?? "");
  // Suggestions follow the reading until the admin types their own value (MAINT-16).
  const [pmsInput, setPms] = useState<string | null>(null);
  const [nextKmInput, setNextKm] = useState<string | null>(null);
  const pms = pmsInput ?? String(nextPmsKm(item?.lastPmsKm ?? null, reading ? Number(reading) : item?.latestKm ?? null));
  const nextKm = nextKmInput ?? (reading ? String(Number(reading) + 5000) : "");
  const [fuel, setFuel] = useState<FuelType | "">(item?.fuel ?? "");
  const vehicle = !!item && isVehicle(item.category);
  const scheduled = type === "Scheduled maintenance";
  const pmsForm = mode === "Log service" && scheduled && item?.category === "Passenger car";
  const tasks = fuel ? pmsTasks(fuel, Number(pms)) : [];
  const descriptionField = (label: string, name = "description") => (
    <FormField label={label}><textarea className={`${input} h-auto min-h-20 py-2`} name={name} maxLength={2000} defaultValue={entry?.description} required /></FormField>
  );
  const adding = mode === "Add equipment";
  const photoOnly = mode === "Equipment photo";
  const replace = mode === "Replace receipt";
  const log = mode === "Log service";
  return (
    <Modal title={mode} close={close} pending={pending}>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const values = new FormData(event.currentTarget);
        startTransition(async () => { await save(values); });
      }}>
        <fieldset disabled={pending} className="grid gap-3">
        {adding || equipment ? (
          <>
            <FormField label="Name"><input className={field} name="name" maxLength={120} defaultValue={equipment?.name} required /></FormField>
            <FormField label="Category">
              <select className={field} name="category" value={category} onChange={(e) => setCategory(e.target.value)} required>
                <option value="" disabled>Select a category</option>
                <CategoryOptions />
              </select>
            </FormField>
            {isVehicle(category) ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Fuel type">
                  <select className={field} name="fuel" defaultValue={equipment?.fuel ?? ""} required>
                    <option value="" disabled>Select a fuel type</option>
                    {fuelTypes.map((name) => <option key={name}>{name}</option>)}
                  </select>
                </FormField>
                {adding ? <FormField label="Odometer reading in km (optional)"><input className={field} name="startKm" {...kmInput} /></FormField> : null}
                <FormField label="Next-due mileage in km (optional)"><input className={field} name="nextKm" {...kmInput} defaultValue={equipment?.nextKm ?? ""} /></FormField>
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Make and model"><input className={field} name="model" maxLength={120} defaultValue={equipment?.model ?? ""} /></FormField>
              <FormField label="Plate, serial number or asset tag"><input className={field} name="identifier" maxLength={120} defaultValue={equipment?.identifier ?? ""} /></FormField>
              <FormField label="Location"><input className={field} name="location" maxLength={120} defaultValue={equipment?.location ?? ""} /></FormField>
              {adding ? <FormField label="Next maintenance"><input className={field} type="date" name="due" /></FormField> : null}
            </div>
          </>
        ) : photoOnly ? null : log || mode === "Edit service" ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {log ? <FormField label="Work type"><select className={field} name="type" value={type} onChange={(e) => setType(e.target.value as Service["type"])}><option>Repair</option><option>Scheduled maintenance</option></select></FormField> : null}
              <FormField label="Completion date"><input className={field} type="date" name="date" defaultValue={entry?.date ?? today} max={today} required /></FormField>
              {vehicle ? (
                <FormField label={scheduled ? "Odometer reading in km" : "Odometer reading in km (optional)"}>
                  <input className={field} name="km" {...kmInput} value={reading} onChange={(e) => setReading(e.target.value)} required={scheduled} />
                </FormField>
              ) : null}
            </div>
            {pmsForm ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  {item.fuel ? <input type="hidden" name="fuel" value={item.fuel} /> : (
                    <FormField label="Fuel type">
                      <select className={field} name="fuel" value={fuel} onChange={(e) => setFuel(e.target.value as FuelType)} required>
                        <option value="" disabled>Select a fuel type</option>
                        {fuelTypes.map((name) => <option key={name}>{name}</option>)}
                      </select>
                    </FormField>
                  )}
                  <FormField label="PMS mileage in km">
                    <input className={field} name="pms" type="number" min={5000} max={9995000} step={5000} value={pms} onChange={(e) => setPms(e.target.value)} required />
                  </FormField>
                </div>
                {tasks.length ? (
                  <fieldset className="rounded-md border border-hairline px-3 py-1">
                    <legend className="px-1 text-sm font-medium">{formatKm(Number(pms))} service checklist</legend>
                    <div className="divide-y divide-hairline">
                      {tasks.map((task, index) => <MarkField key={`${fuel}-${pms}-${index}`} position={index + 1} label={`${task.task} · ${task.action}`} />)}
                    </div>
                  </fieldset>
                ) : <p className="text-sm text-slate">{fuel ? "Enter a PMS mileage in steps of 5,000 km to see the checklist." : "Choose the fuel type to see the checklist."}</p>}
              </>
            ) : null}
            {descriptionField("What was done")}
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Technician or shop"><input className={field} name="shop" maxLength={120} defaultValue={entry?.shop ?? ""} /></FormField>
              <FormField label="Cost (₱)"><input className={field} type="number" min="0" max="9999999999.99" step="0.01" name="cost" defaultValue={entry?.cost ?? ""} /></FormField>
            </div>
            {pmsForm ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Next maintenance"><input className={field} type="date" name="due" defaultValue={addMonths(today, 6)} required /></FormField>
                <FormField label="Next-due mileage in km"><input className={field} name="nextKm" {...kmInput} value={nextKm} onChange={(e) => setNextKm(e.target.value)} /></FormField>
              </div>
            ) : log && scheduled ? (
              <>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={changeDue} onChange={(event) => setChangeDue(event.target.checked)} />
                  Update next maintenance date
                </label>
                {changeDue ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Next maintenance"><input className={field} type="date" name="due" defaultValue={item?.due ?? ""} /></FormField>
                    {vehicle ? <FormField label="Next-due mileage in km"><input className={field} name="nextKm" {...kmInput} defaultValue={item?.nextKm ?? ""} /></FormField> : null}
                  </div>
                ) : null}
              </>
            ) : log && problems.length ? (
              <fieldset className="grid gap-1.5 rounded-md border border-hairline px-3 py-2 text-sm">
                <legend className="px-1 font-medium">Problems fixed</legend>
                {problems.map((p) => <label key={p.id} className="flex min-h-7 items-center gap-2"><input type="checkbox" name="fixed" value={p.id} /> {p.description}</label>)}
              </fieldset>
            ) : null}
          </>
        ) : mode === "Correct checklist" && entry ? (
          <div className="divide-y divide-hairline">
            {entry.checklist.map((row) => <MarkField key={row.position} position={row.position} label={`${row.task} · ${row.action}`} mark={row.mark} linked={!!row.problem} />)}
          </div>
        ) : mode === "Report problem" ? descriptionField("What needs repair?") : mode === "Close report" ? descriptionField("Why does this report not need a repair?", "reason") : mode === "Attach receipts" || replace ? (
          <FormField label={replace ? "Replacement receipt" : "PDF or photo receipts"}>
            <input className={`${field} h-auto py-2`} type="file" ref={receiptInput} accept={Object.keys(fileExtensions).join(",")} multiple={!replace} required />
          </FormField>
        ) : (
          <p className="text-sm text-slate">{mode === "Archive equipment" ? "This moves the unit to Archived. Its service history and receipts stay available." : mode === "Restore equipment" ? "This returns the unit to the active equipment list." : mode === "Mark out of service" ? "This marks the unit unavailable for use." : "This marks the unit available for use."}</p>
        )}
        {adding || equipment || photoOnly ? (
          <>
            <FormField label={photoOnly ? "Choose a photo" : "Equipment photo (optional)"}>
              <input
                className={`${input} h-auto py-2`}
                ref={photoInput}
                type="file"
                accept={photoTypes.join(",")}
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  const valid = !selected || (photoTypes.includes(selected.type) && selected.size > 0 && selected.size <= fileSizeLimit);
                  event.target.setCustomValidity(valid ? "" : "Choose a JPG, PNG or WebP photo of 6 MB or less.");
                  setNewPhoto(valid ? selected ?? null : null);
                }}
              />
            </FormField>
            {newPhoto ? <EquipmentPhoto name={item?.name ?? "new equipment"} file={newPhoto} className="aspect-[4/3] w-40 rounded-md" /> : item && !adding && item.photoPath ? (
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="removePhoto" /> Remove current photo</label>
            ) : null}
          </>
        ) : null}
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={close}>Cancel</button>
          <button type="submit" className={btnPrimary}>{pending ? "Saving…" : equipment || photoOnly || mode === "Edit service" || mode === "Correct checklist" ? "Save changes" : mode}</button>
        </div>
        </fieldset>
      </form>
    </Modal>
  );
}
