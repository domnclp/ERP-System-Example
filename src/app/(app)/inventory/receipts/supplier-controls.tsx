"use client";

import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { Dialog } from "@/components/dialog";
import { btnOutline, btnPrimary, btnRowDanger, btnSecondary, input } from "@/components/ui";
import { Archive, Edit, Undo } from "@material-symbols-svg/react/w300";
import type { FormResult } from "@/lib/forms";
import { editSupplier, setSupplierArchived } from "../actions";

const label = "mb-1.5 block text-sm font-medium text-ink";
type Details = { id: string; name: string; address: string | null; phone: string | null; contact_person: string | null };

// INV-5: edit a supplier's name and details. Name and address are required; a filled address can't be cleared.
export function EditSupplierButton({ supplier }: { supplier: Details }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(editSupplier.bind(null, supplier.id), {});
  const id = useId();
  const typed = result.values ?? {};

  useEffect(() => {
    if (result.ok) dialog.current?.close();
  }, [result]);

  const fields = [
    ["name", "Name", supplier.name, 120, true],
    ["address", "Address", supplier.address, 200, true],
    ["phone", "Phone number", supplier.phone, 40, false],
    ["contactPerson", "Contact person", supplier.contact_person, 120, false],
  ] as const;
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={btnOutline}><Edit width={16} height={16} aria-hidden="true" />Edit supplier</button>
      <Dialog ref={dialog} title="Edit supplier" sub="The change shows everywhere this supplier appears, old receipts included.">
        <form key={result.at ?? "initial"} action={action} className="mt-5">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {fields.map(([name, title, saved, max, required]) => (
              <div key={name}>
                <label htmlFor={`${id}-${name}`} className={label}>
                  {title}{required ? null : <span className="font-normal text-slate"> (optional)</span>}
                </label>
                <input id={`${id}-${name}`} name={name} required={required} maxLength={max} autoComplete="off"
                  type={name === "phone" ? "tel" : "text"} defaultValue={typed[name] ?? saved ?? ""} className={input} />
              </div>
            ))}
          </div>
          {result.error ? <p role="alert" className="mt-4 text-sm text-danger">{result.error}</p> : null}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save"}</button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

// INV-5: archive asks first; restore doesn't, since it only brings the supplier back.
export function SupplierArchiveButton({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [pending, startTransition] = useTransition();
  const [dialog, confirm] = useConfirm();

  function archive() {
    confirm({
      title: `Archive ${name}?`,
      body: "It leaves the supplier list on Receive Items. Its past receipts are kept. You can restore it later.",
      confirmLabel: "Archive supplier",
      risky: true,
      pendingLabel: "Archiving…",
      run: async () => setResult(await setSupplierArchived(id, true)),
    });
  }
  const restore = () => startTransition(async () => setResult(await setSupplierArchived(id, false)));

  return (
    <div className="flex flex-col items-end gap-1">
      {archived ? (
        <button type="button" disabled={pending} onClick={restore} className={btnOutline}><Undo width={16} height={16} aria-hidden="true" />{pending ? "Restoring…" : "Restore supplier"}</button>
      ) : (
        <button type="button" onClick={archive} className={btnRowDanger}><Archive width={16} height={16} aria-hidden="true" />Archive supplier</button>
      )}
      {dialog}
      {result?.error ? <p role="alert" className="max-w-64 text-right text-xs text-danger">{result.error}</p> : null}
    </div>
  );
}
