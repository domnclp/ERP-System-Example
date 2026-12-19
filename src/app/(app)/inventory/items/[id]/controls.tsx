"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Archive, Close, Edit, Undo } from "@material-symbols-svg/react/w300";
import { ChoiceField } from "@/components/choice-select";
import { ComboField } from "@/components/combo-field";
import { useConfirm } from "@/components/confirm-dialog";
import { Dialog } from "@/components/dialog";
import { btnOutline, btnPrimary, btnRowDanger, btnSecondary, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { deleteItem, editItem, setItemArchived, setOpeningCost, setReorderLevel } from "../../actions";

const label = "mb-1.5 block text-sm font-medium text-ink";
type Item = { id: string; name: string; size: string | null; category: string; stockroom: string; unit: string };

// INV-4: fix an item's name, size, category and unit. `locked` says why the unit and the other stockroom's
// categories can't change (a count or a release), or is null.
export function EditItemButton({ item, categories, units, locked }: {
  item: Item; categories: { id: string; name: string; stockroom: string }[]; units: string[]; locked: string | null;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(editItem.bind(null, item.id), {});
  const id = useId();
  const typed = result.values ?? {};
  const [unit, setUnit] = useState(typed.unit ?? item.unit);

  useEffect(() => {
    if (result.ok) dialog.current?.close();
  }, [result]);

  const choices = categories.map((c) => ({
    value: c.id, label: `${c.name} · ${c.stockroom}`, off: locked && c.stockroom !== item.stockroom ? locked : undefined,
  }));
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={btnOutline}><Edit width={16} height={16} aria-hidden="true" /> Edit</button>
      <Dialog ref={dialog} title="Edit item" sub="The change shows everywhere this item appears, old movements included.">
        <form key={result.at ?? "initial"} action={action} className="mt-5">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-name`} className={label}>Name</label>
              <input id={`${id}-name`} name="name" required maxLength={120} autoComplete="off" defaultValue={typed.name ?? item.name} className={input} />
            </div>
            <div>
              <label htmlFor={`${id}-size`} className={label}>Size <span className="font-normal text-slate">(optional)</span></label>
              <input id={`${id}-size`} name="size" maxLength={40} autoComplete="off" defaultValue={typed.size ?? item.size ?? ""} className={input} />
            </div>
            <div>
              <label htmlFor={`${id}-category`} className={label}>Category</label>
              <ChoiceField id={`${id}-category`} name="category" label="Category" choices={choices}
                defaultValue={typed.category ?? categories.find((c) => c.name === item.category)?.id} className="h-12! text-sm!" />
            </div>
            <div>
              <label htmlFor={`${id}-unit`} className={label}>Unit</label>
              {locked ? (
                <input id={`${id}-unit`} name="unit" value={item.unit} readOnly aria-describedby={`${id}-unit-note`} className={`${input} bg-copy-2`} />
              ) : (
                <ComboField id={`${id}-unit`} name="unit" value={unit} onChange={setUnit} options={units.map((u) => ({ label: u }))}
                  required maxLength={40} placeholder="Such as piece" newNote="New unit" describedBy={`${id}-unit-note`} />
              )}
              <p id={`${id}-unit-note`} className="mt-1 text-xs text-slate">
                {locked ?? "A new unit relabels the quantities. It never converts them: 10 piece becomes 10 of the new unit."}
              </p>
            </div>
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

// INV-4: Archive, or Restore on an archived item. A refusal shows in the dialog. `className` lets the archived list use a row button.
export function ArchiveItemButton({ id, label, archived, className }: { id: string; label: string; archived: boolean; className?: string }) {
  const [dialog, confirm] = useConfirm();
  const run = () => confirm(archived ? {
    title: `Restore ${label}?`,
    body: "It comes back to the item list, the pickers and Count.",
    confirmLabel: "Restore item",
    pendingLabel: "Restoring…",
    run: async () => (await setItemArchived(id, false)).error,
  } : {
    title: `Archive ${label}?`,
    body: "It leaves the item list, the pickers and Count. It moves to Archived items in the Menu. You can restore it there.",
    confirmLabel: "Archive item",
    risky: true,
    pendingLabel: "Archiving…",
    run: async () => (await setItemArchived(id, true)).error,
  });
  return (
    <>
      <button type="button" onClick={run} className={className ?? (archived ? btnOutline : btnRowDanger)}>
        {archived ? <Undo width={16} height={16} aria-hidden="true" /> : <Archive width={16} height={16} aria-hidden="true" />}
        {archived ? "Restore" : "Archive"}
      </button>
      {dialog}
    </>
  );
}

// REC-1: Delete, offered only on Archived items for an item on no movement line and no count. A refusal shows in the dialog.
export function DeleteItemButton({ id, label }: { id: string; label: string }) {
  const [dialog, confirm] = useConfirm();
  const remove = () => confirm({
    title: `Delete ${label}?`,
    body: "The item is removed for good. This can't be undone.",
    confirmLabel: "Delete item",
    risky: true,
    pendingLabel: "Deleting…",
    run: async () => (await deleteItem(id)).error,
  });
  return (
    <>
      <button type="button" onClick={remove} className={btnRowDanger}>Delete</button>
      {dialog}
    </>
  );
}

// One figure on the item page, with its box shown only after pressing Edit: the reorder level (INV-14, blank clears it)
// or the opening unit cost (INV-12).
const FIGURES = {
  level: {
    save: setReorderLevel, placeholder: "Not set", suffix: (unit: string) => unit, field: (unit: string) => `Reorder level in ${unit}`,
    edit: "Edit reorder level", note: "Marked Low stock at or below this. Leave blank for none.",
  },
  cost: {
    save: setOpeningCost, placeholder: "0.00", suffix: (unit: string) => `per ${unit}`, field: (unit: string) => `Opening unit cost per ${unit}`,
    edit: "Edit opening unit cost", note: "From the last invoice. It's fixed once the item has a receipt.",
  },
};
export function FigureForm({ id, figure, value, unit, children }: {
  id: string; figure: keyof typeof FIGURES; value: string | null; unit: string; children: React.ReactNode;
}) {
  const f = FIGURES[figure];
  const [result, action, pending] = useActionState<FormResult, FormData>(f.save.bind(null, id), {});
  // `from` is the result on screen when Edit was pressed: a later save closes the box, a later error keeps it open.
  const [edit, setEdit] = useState<{ from: FormResult; open: boolean }>();
  const fresh = edit?.from !== result;
  const open = !!edit?.open && (!fresh || !!result.error);
  const error = fresh ? result.error : undefined;
  const field = useId();
  const close = () => setEdit({ from: result, open: false });
  return (
    <form action={action} onKeyDown={(e) => { if (open && e.key === "Escape") close(); }}>
      {open ? (
        <div className="flex h-8 items-center gap-2">
          <input name={figure} autoFocus inputMode="decimal" autoComplete="off" placeholder={f.placeholder}
            aria-label={f.field(unit)} aria-invalid={!!error} aria-describedby={`${field}-note`}
            defaultValue={(error ? result.values?.[figure] : undefined) ?? value ?? ""} className={`${input} h-8! min-w-0 flex-1 px-2! tabular-nums`} />
          <span className="text-sm text-slate">{f.suffix(unit)}</span>
          <button type="submit" disabled={pending} className={`${btnOutline} h-8!`}>{pending ? "Saving…" : "Save"}</button>
          <button type="button" disabled={pending} onClick={close} aria-label="Cancel" className={`${btnSecondary} h-8! px-2!`}>
            <Close width={16} height={16} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex h-8 items-center justify-between gap-2">
          {children}
          {/* Focus comes back here when the box closes. */}
          <button type="button" autoFocus={!!edit} onClick={() => setEdit({ from: result, open: true })}
            aria-label={f.edit} className={`${btnSecondary} h-8!`}>Edit</button>
        </div>
      )}
      <p id={`${field}-note`} aria-live="polite" className={`text-xs not-empty:mt-1.5 ${error ? "text-danger" : "text-slate"}`}>
        {open ? error ?? f.note : result.ok}
      </p>
    </form>
  );
}
