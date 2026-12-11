"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Box, Hashtag, User, Xmark } from "iconoir-react";
import { useRouter } from "next/navigation";
import { ChoiceField } from "@/components/choice-select";
import { btnPrimary, card, input, nameLink } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import type { FormResult } from "@/lib/forms";
import { changeMovement } from "./actions";
import { uploadPhoto } from "./upload";
import { DateField, label, removeButton, section, SectionHead, UploadBox } from "./form-parts";

type Movement = {
  id: string; kind: string; stockroom: string | null; movedOn: string; employeeId: string | null; jobOrder: string | null;
  reason: string | null; photoPath: string | null;
  // lockedOn: the date of the count that locks the line's item and quantity, or null.
  lines: { id: string; itemId: string; item: string; unit: string; quantity: string; lockedOn: string | null }[];
};

const readOnly = `${input} bg-copy-2`;

// INV-9: Change on a saved release, return or write-off, with the fields it was recorded with. A release line
// moves to another item in its stockroom, or a wrong one is removed while another stays. A count since it was
// recorded locks its date, items and quantities; taken by, the job order, the reason and the photo stay changeable.
export function ChangeMovementForm({ movement, lockedOn, items, employees, today, back }: {
  movement: Movement; lockedOn: string | null; items: { id: string; label: string; unit: string; hint: string }[];
  employees: { id: string; name: string }[]; today: string; back: string;
}) {
  const id = useId();
  const router = useRouter();
  const [result, setResult] = useState<FormResult>({});
  const [pending, startTransition] = useTransition();
  const [takenBy, setTakenBy] = useState(movement.employeeId ?? "");
  const uploaded = useRef(new WeakMap<File, string>());
  const photo = useRef<HTMLInputElement>(null);
  const release = movement.kind === "Release";
  const [lines, setLines] = useState(movement.lines);
  const [removed, setRemoved] = useState<string[]>([]);
  const itemChoices = items.map((i) => ({ value: i.id, label: i.label, hint: i.hint }));
  const writeOff = movement.kind === "Write-off";
  const lockNote = (on: string | null) => (on ? `Locked by the count on ${on}.` : null);
  const locked = lockNote(lockedOn);

  function save(form: FormData) {
    startTransition(async () => {
      try {
        const file = photo.current?.files?.[0];
        let path: string | null = null;
        if (file) {
          path = uploaded.current.get(file) ?? await uploadPhoto(file);
          uploaded.current.set(file, path);
        }
        const saved = await changeMovement(movement.id, path, form);
        setResult(saved);
        // Replace, so Back from the stock card doesn't open the form again.
        if (saved.ok) router.replace(back);
      } catch (error) {
        setResult({ error: error instanceof Error ? error.message : "Couldn't save. Try again." });
      }
    });
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || !event.currentTarget.reportValidity()) return;
        // The picker posts a hidden input, which has no native check.
        if (release && !takenBy) return setResult({ error: "Choose who took the stock." });
        save(new FormData(event.currentTarget));
      }}
      className={`${card} px-5 py-5`}
    >
      <fieldset disabled={pending}>
        <section aria-labelledby={`${id}-items-h`} className={section}>
          <SectionHead id={`${id}-items-h`} title="Items"
            sub={lines.every((l) => l.lockedOn) ? `The ${release ? "items and " : ""}quantities are locked.` : release ? "Fix an item or quantity, or remove a wrong line." : "Fix a quantity."} />
          {removed.map((line) => <input key={line} type="hidden" name="removed" value={line} />)}
          <div className="grid gap-3">
            {lines.map((line, n) => {
              const at = `${id}-line-${line.id}`;
              const lineLocked = lockNote(line.lockedOn);
              const unit = items.find((i) => i.id === line.itemId)?.unit ?? line.unit;
              return (
                <div key={line.id} className={`grid gap-3 border-t border-rule pt-3 first:border-0 first:pt-0 sm:items-start ${release ? "sm:grid-cols-[2fr_1fr_3rem]" : "sm:grid-cols-[2fr_1fr]"}`}>
                  <input type="hidden" name="line" value={line.id} />
                  <div>
                    <label htmlFor={`${at}-item`} className={label}>Item</label>
                    {release && !lineLocked ? (
                      <ChoiceField id={`${at}-item`} name="item" label={`Item ${n + 1}`} placeholder="Choose an item" icon={<Box width={16} height={16} strokeWidth={1.5} />}
                        choices={itemChoices} search defaultValue={line.itemId}
                        onChange={(itemId) => setLines((ls) => ls.map((l) => (l.id === line.id ? { ...l, itemId } : l)))} className="h-12! text-sm!" />
                    ) : (
                      <>
                        <input id={`${at}-item`} value={line.item} readOnly className={readOnly} />
                        <input type="hidden" name="item" value={line.itemId} />
                      </>
                    )}
                  </div>
                  <div>
                    <label htmlFor={`${at}-quantity`} className={label}>Quantity ({unit})</label>
                    <input id={`${at}-quantity`} name="quantity" type="number" required min="0.01" step="0.01" inputMode="decimal"
                      readOnly={!!lineLocked} aria-describedby={lineLocked ? `${at}-locked` : undefined} defaultValue={line.quantity}
                      className={`${lineLocked ? readOnly : input} text-right tabular-nums`} />
                    {lineLocked ? <p id={`${at}-locked`} className="mt-1 text-xs text-slate">{lineLocked}</p> : null}
                  </div>
                  {release ? (
                    // sm:mt-6.5 sets it level with the fields, as on Release Items.
                    <button type="button" disabled={lines.length === 1 || !!lineLocked}
                      onClick={() => { setLines((ls) => ls.filter((l) => l.id !== line.id)); setRemoved((r) => [...r, line.id]); }}
                      aria-label={`Remove item ${n + 1}`} title={lineLocked ?? (lines.length === 1 ? "A release keeps one line. Cancel it instead." : "Remove this line")}
                      className={`${removeButton} sm:mt-6.5`}>
                      <Xmark width={20} height={20} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        <section aria-labelledby={`${id}-details-h`} className={section}>
          <SectionHead id={`${id}-details-h`} title="Details"
            sub={release ? "Release date, who took the stock and the job order it's for" : movement.kind.startsWith("Return") ? "Not before the receipt or release date, or after today" : "Not after today"} />
          <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
            {locked ? (
              <div>
                <label htmlFor={`${id}-date`} className={label}>Date</label>
                <input id={`${id}-date`} value={formatDate(movement.movedOn)} readOnly aria-describedby={`${id}-date-locked`} className={readOnly} />
                <input type="hidden" name="date" value={movement.movedOn} />
                <p id={`${id}-date-locked`} className="mt-1 text-xs text-slate">{locked}</p>
              </div>
            ) : <DateField id={`${id}-date`} title="Date" today={today} start={movement.movedOn} />}
            {release ? (
              <>
                <div>
                  <label htmlFor={`${id}-employee`} className={label}>Taken by</label>
                  <ChoiceField id={`${id}-employee`} name="employee" label="Taken by" placeholder="Choose an employee"
                    icon={<User width={16} height={16} strokeWidth={1.5} />}
                    choices={employees.map((e) => ({ value: e.id, label: e.name }))} search defaultValue={takenBy} onChange={setTakenBy} className="h-12! text-sm!" />
                </div>
                {movement.stockroom === "Materials" ? (
                  <div>
                    <label htmlFor={`${id}-job`} className={label}>Job order number</label>
                    <div className="relative">
                      <Hashtag width={16} height={16} strokeWidth={1.5} aria-hidden="true" className="pointer-events-none absolute top-4 left-3 text-slate" />
                      <input id={`${id}-job`} name="jobOrder" required maxLength={60} autoComplete="off" defaultValue={movement.jobOrder ?? ""} className={`${input} pl-9`} />
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="sm:col-span-2">
                <label htmlFor={`${id}-reason`} className={label}>Reason{writeOff ? null : " (optional)"}</label>
                <input id={`${id}-reason`} name="reason" required={writeOff} maxLength={200} autoComplete="off" defaultValue={movement.reason ?? ""} className={input} />
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby={`${id}-photo-h`} className={section}>
          <UploadBox id={`${id}-photo`} title={<><span id={`${id}-photo-h`}>{release ? "Signed slip" : "Photo"}</span> <span className="font-normal text-slate">(only to replace it)</span></>}
            inputRef={photo} what={release ? "the signed slip" : "a new photo"} />
          {movement.photoPath ? (
            <a href={`/inventory/files/${movement.photoPath}`} target="_blank" rel="noopener" className={`${nameLink} mt-2 inline-block text-sm`}>
              View the current {release ? "slip" : "photo"}
            </a>
          ) : null}
        </section>

        <div className="grid gap-3 pt-5">
          {result.error ? <p role="alert" className="rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">{result.error}</p> : null}
          {result.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
          <div className="flex justify-end">
            <button type="submit" className={btnPrimary}>{pending ? "Saving…" : "Save changes"}</button>
          </div>
        </div>
      </fieldset>
    </form>
  );
}
