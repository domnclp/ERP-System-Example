"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { Add, Archive, Edit } from "@material-symbols-svg/react/w300";
import { useConfirm } from "@/components/confirm-dialog";
import { btnRow, btnRowDanger, btnSecondary, cardTd, input } from "@/components/ui";
import type { CSSProperties } from "react";
import type { FormResult } from "@/lib/forms";
import { DEPARTMENT_SWATCHES } from "@/lib/labels";
import { archiveDesignation, createDepartment, createDesignation, deleteDepartment, renameDepartment, renameDesignation, setDepartmentColour, setFieldStaff } from "../actions";

// A row's Archive stays quiet until hovered; the confirm guards it.
const btnQuietDanger = btnRowDanger.replace("text-danger", "text-slate hover:text-danger");

function Message({ result }: { result: FormResult }) {
  if (result.error) return <p role="alert" className="mt-2 text-sm text-danger">{result.error}</p>;
  if (result.ok) return <p role="status" className="mt-2 text-sm text-ink">{result.ok}</p>;
  return null;
}

type IdAction = (id: string, prev: FormResult, formData: FormData) => Promise<FormResult>;

// A rename field: Enter or Save saves, Escape or Cancel closes it (REC-2).
function RenameField({ id, name, label, action: rename, onClose }: { id: string; name: string; label: string; action: IdAction; onClose: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, formData) => {
    const next = await rename(id, prev, formData);
    if (next.ok) onClose();
    return next;
  }, {});
  return (
    <form action={action}>
      <div className="flex items-center gap-1">
        <label htmlFor={`name-${id}`} className="sr-only">{`New name for ${label} ${name}`}</label>
        <input
          id={`name-${id}`}
          name="name"
          required
          autoFocus
          autoComplete="off"
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => e.key === "Escape" && onClose()}
          defaultValue={result.values?.name ?? name}
          aria-invalid={Boolean(result.error)}
          className={`${input} h-8! max-w-64 px-2.5`}
        />
        <button type="submit" disabled={pending} className={btnRow}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
      </div>
      <Message result={result} />
    </form>
  );
}

// Open is null until first opened, so only a closed field sends focus back to Edit.
function useEditing() {
  const [open, setOpen] = useState<boolean | null>(null);
  return { open: Boolean(open), refocus: open === false, start: () => setOpen(true), close: () => setOpen(false) };
}

// The department's name, its colour right after it, and Edit at the far right (REC-2).
export function DepartmentName({ id, name, canEdit, children }: { id: string; name: string; canEdit: boolean; children: ReactNode }) {
  const editing = useEditing();
  if (editing.open) return <RenameField id={id} name={name} label="department" action={renameDepartment} onClose={editing.close} />;
  return (
    <div className="flex w-full items-center gap-2">
      <h2 className="text-xl font-bold text-ink">{name}</h2>
      {children}
      {canEdit ? (
        <button type="button" autoFocus={editing.refocus} onClick={editing.start} aria-label={`Rename department ${name}`} className={`${btnSecondary} ml-auto`}><Edit width={16} height={16} aria-hidden="true" />Edit</button>
      ) : null}
    </div>
  );
}

// One job designation row; Edit beside Archive opens the rename field in the name cell (REC-2).
export function DesignationRow({ id, name, heldBy, fieldStaff, can }: { id: string; name: string; heldBy: ReactNode; fieldStaff: boolean; can: { edit: boolean; archive: boolean } }) {
  const editing = useEditing();
  return (
    <tr className="border-t border-rule">
      <td className={cardTd}>
        {editing.open ? <RenameField id={id} name={name} label="job designation" action={renameDesignation} onClose={editing.close} /> : name}
      </td>
      <td className={cardTd}>{heldBy}</td>
      <td className={cardTd}>{can.edit ? <FieldStaffBox id={id} name={name} fieldStaff={fieldStaff} /> : fieldStaff ? "Yes" : "No"}</td>
      {can.edit || can.archive ? (
        <td className={`${cardTd} text-right`}>
          <div className="flex justify-end gap-1">
            {can.edit && !editing.open ? (
              <button type="button" autoFocus={editing.refocus} onClick={editing.start} aria-label={`Rename ${name}`} className={btnSecondary}>Edit</button>
            ) : null}
            {can.archive ? <ArchiveButton id={id} name={name} thing="job designation" action={archiveDesignation} /> : null}
          </div>
        </td>
      ) : null}
    </tr>
  );
}

// The colour dot opens the swatches; choosing one saves it straight away (REC-2).
export function DepartmentColourPicker({ id, colour }: { id: string; colour: string }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(setDepartmentColour.bind(null, id), {});
  const current = DEPARTMENT_SWATCHES.find((s) => s.key === colour);
  return (
    <details className="relative">
      <summary
        title="Change colour"
        className="grid size-8 cursor-pointer list-none place-items-center rounded-md hover:bg-copy-2 [&::-webkit-details-marker]:hidden"
      >
        <span className="sr-only">Colour: {current?.label ?? colour}. Change colour</span>
        <span aria-hidden="true" style={{ "--dept": `var(--chart-${colour})` } as CSSProperties} className="dept-dot size-4 rounded-full" />
      </summary>
      <form action={action} className="absolute top-full left-0 z-10 mt-1 rounded-md border border-hairline bg-card p-2 shadow-md">
        <fieldset disabled={pending}>
          <legend className="sr-only">Colour</legend>
          <div className="flex gap-1.5">
            {DEPARTMENT_SWATCHES.map((s) => (
              <button
                key={s.key}
                type="submit"
                name="colour"
                value={s.key}
                aria-label={s.label}
                aria-pressed={s.key === colour}
                title={s.label}
                style={{ "--dept": `var(--chart-${s.key})` } as CSSProperties}
                className="dept-dot size-6 rounded-full ring-offset-2 ring-offset-surface hover:ring-2 hover:ring-line aria-pressed:ring-2 aria-pressed:ring-ink"
              />
            ))}
          </div>
        </fieldset>
        <Message result={result} />
      </form>
    </details>
  );
}

export function ArchiveButton({ id, name, thing, action: archiveIt }: { id: string; name: string; thing: "department" | "job designation"; action: (id: string) => Promise<FormResult> }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();
  function archive() {
    confirm({
      title: `Archive ${name}?`,
      body: `It leaves the ${thing} list.`,
      confirmLabel: `Archive ${thing}`,
      risky: true,
      pendingLabel: "Archiving…",
      run: async () => setResult(await archiveIt(id)),
    });
  }
  return (
    <div>
      <button type="button" onClick={archive} aria-label={thing === "department" ? undefined : `Archive ${name}`} className={thing === "department" ? btnRowDanger : btnQuietDanger}>{thing === "department" ? <><Archive width={16} height={16} aria-hidden="true" />Archive department</> : "Archive"}</button>
      {dialog}
      {result ? <Message result={result} /> : null}
    </div>
  );
}

// Only for a department no employee belongs to (REC-1).
export function DeleteDepartmentButton({ id, name }: { id: string; name: string }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [dialog, confirm] = useConfirm();
  function remove() {
    confirm({
      title: `Delete ${name}?`,
      body: "The department and its job designations are removed for good. This can't be undone.",
      confirmLabel: "Delete department",
      risky: true,
      pendingLabel: "Deleting…",
      run: async () => setResult(await deleteDepartment(id)),
    });
  }
  return (
    <div>
      <button type="button" onClick={remove} aria-label={`Delete department ${name}`} className={btnRowDanger}>Delete department</button>
      {dialog}
      {result?.error ? <Message result={result} /> : null}
    </div>
  );
}

export function RestoreButton({ id, name, action: restore }: { id: string; name: string; action: (id: string) => Promise<FormResult> }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    // contents: the button and its message join the row, the message on its own line
    <div className="contents">
      <button type="button" disabled={pending} aria-label={`Restore ${name}`} onClick={() => startTransition(async () => setResult(await restore(id)))} className={btnRow}>
        {pending ? "Restoring…" : "Restore"}
      </button>
      {result?.error ? <div className="basis-full"><Message result={result} /></div> : null}
    </div>
  );
}

// The Field staff mark (REC-2), saved when ticked or unticked. The tick moves
// at once and goes back if the save fails. Under 768px the label around it makes a 44px target, like the buttons.
export function FieldStaffBox({ id, name, fieldStaff }: { id: string; name: string; fieldStaff: boolean }) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(fieldStaff);
  return (
    <div>
      <label className="relative inline-grid size-8 cursor-pointer place-items-center rounded-md hover:bg-copy-2 max-md:before:absolute max-md:before:-inset-1.5">
        <input
          type="checkbox"
          checked={shown}
          disabled={pending}
          aria-label={`${name} is field staff`}
          onChange={(e) => {
            const next = e.currentTarget.checked;
            startTransition(async () => {
              setShown(next);
              setResult(await setFieldStaff(id, next));
            });
          }}
          className="size-4 accent-navy-800"
        />
      </label>
      {result?.error ? <Message result={result} /> : null}
    </div>
  );
}

export function AddDepartmentForm() {
  const [result, action, pending] = useActionState<FormResult, FormData>(createDepartment, {});
  return (
    <form key={result.at ?? "initial"} action={action} className="mt-2 border-t border-rule px-1">
      <AddField id="new-department" label="New department" placeholder="Warehouse…" pending={pending} result={result} />
    </form>
  );
}

// A quiet "Add job designation" that opens the field; it stays open for the next name.
export function AddDesignationForm({ departmentId }: { departmentId: string }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(createDesignation.bind(null, departmentId), {});
  const editing = useEditing();
  if (!editing.open) {
    return (
      <button type="button" autoFocus={editing.refocus} onClick={editing.start} className={`${btnSecondary} mt-2`}>
        <Add width={16} height={16} aria-hidden="true" />
        Add job designation
      </button>
    );
  }
  const id = `new-designation-${departmentId}`;
  return (
    <form key={result.at ?? "initial"} action={action} className="mt-2">
      <div className="flex items-center gap-1">
        <label htmlFor={id} className="sr-only">New job designation</label>
        <input id={id} name="name" required autoFocus autoComplete="off" aria-invalid={Boolean(result.error)} placeholder="Driver…" defaultValue={result.values?.name} onKeyDown={(e) => e.key === "Escape" && editing.close()} className={`${input} h-8! max-w-64 px-2.5`} />
        <button type="submit" disabled={pending} className={btnRow}>{pending ? "Adding…" : "Add"}</button>
        <button type="button" onClick={editing.close} className={btnSecondary}>Cancel</button>
      </div>
      <Message result={result} />
    </form>
  );
}

// After a submit the form remounts (its key is the result's time), so focus
// goes back to the field: ready for the next name, or for fixing the error.
function AddField({ id, label, placeholder, pending, result }: { id: string; label: string; placeholder: string; pending: boolean; result: FormResult }) {
  return (
    <>
      <div className="mt-3 flex max-w-md gap-2">
        <label htmlFor={id} className="sr-only">{label}</label>
        <input id={id} name="name" required autoComplete="off" autoFocus={Boolean(result.at)} aria-invalid={Boolean(result.error)} placeholder={placeholder} defaultValue={result.values?.name} className={input} />
        <button type="submit" disabled={pending} className={`${btnSecondary} h-12`}>
          {pending ? "Adding…" : "Add"}
        </button>
      </div>
      <Message result={result} />
    </>
  );
}
