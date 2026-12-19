"use client";

import { useState, type ReactNode, type Ref } from "react";
import { CloudUpload } from "@material-symbols-svg/react/w300";
import { DatePicker } from "@/components/date-picker";
import { formatDate } from "@/lib/dates";

// Parts shared by Receive Items and Release Items, so the two pages stay alike.
export const label = "mb-1.5 block text-sm font-medium text-ink";
// From 1280px a line is two rows: what the item is, then its numbers. Two columns below that.
export const row = "grid gap-3 border-t border-rule pt-4 first:border-0 first:pt-0 sm:grid-cols-2 xl:grid-cols-[1.75rem_minmax(0,2fr)_minmax(0,0.9fr)_minmax(0,1.4fr)_minmax(0,1fr)_3rem] xl:items-start";
export const secondRow = "contents xl:col-span-4 xl:col-start-2 xl:grid xl:grid-cols-3 xl:items-start xl:gap-3";
export const wide = "sm:col-span-2 xl:col-span-4 xl:col-start-2";
export const section = "border-b border-rule pb-5 not-first:pt-5";
export const numberBadge = "grid size-7 place-items-center rounded-md bg-navy-800 text-xs font-bold text-white";
export const removeButton = "inline-flex size-12 items-center justify-center justify-self-start rounded-md border border-line bg-surface text-danger transition-colors hover:border-danger hover:bg-danger-bg disabled:cursor-not-allowed disabled:text-slate disabled:opacity-50";

export function SectionHead({ id, title, sub }: { id: string; title: string; sub: string }) {
  return (
    <div className="mb-4">
      <h2 id={id} className="text-base font-bold text-ink">{title}</h2>
      <p className="text-sm text-slate">{sub}</p>
    </div>
  );
}

// Two radio cards with a line under each; the chosen card gets the link border and a tint.
export function RadioCards<T extends string>({ name, value, onChange, choices }: {
  name: string; value: T; onChange: (value: T) => void; choices: readonly (readonly [T, string, string])[];
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {choices.map(([choice, title, sub]) => (
        <label key={choice}
          className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 transition-colors hover:border-line-strong has-checked:border-link has-checked:bg-copy-2 has-focus-visible:outline-2 has-focus-visible:outline-link">
          <input type="radio" name={name} value={choice} checked={value === choice} onChange={() => onChange(choice)} className="mt-0.5 size-4 accent-navy-800" />
          <span>
            <span className="block text-sm font-medium text-ink">{title}</span>
            <span className="block text-xs text-slate">{sub}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

// A date field with Set to today at the label's right. It starts on `start`, or today.
export function DateField({ id, title, today, start }: { id: string; title: string; today: string; start?: string }) {
  const [round, setRound] = useState(0);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className={label}>{title}</label>
        {/* A new key starts the picker over on today. */}
        <button type="button" onClick={() => setRound((r) => r + 1)} className="text-xs font-medium text-link hover:underline">
          Set to today ({formatDate(today)})
        </button>
      </div>
      <DatePicker key={round} id={id} name="date" today={today} defaultValue={round ? today : start ?? today} />
    </div>
  );
}

// A dashed click-or-drop box. The file input covers it, unseen, so a click or a dropped file goes straight to it.
export function UploadBox({ id, title, inputRef, required, what }: {
  id: string; title: ReactNode; inputRef: Ref<HTMLInputElement>; required?: boolean; what: string;
}) {
  const [fileName, setFileName] = useState("");
  const [dragging, setDragging] = useState(false);
  return (
    <div>
      <label htmlFor={id} className={label}>{title}</label>
      <div onDragEnter={() => setDragging(true)} onDragLeave={() => setDragging(false)} onDrop={() => setDragging(false)}
        className={`relative grid place-items-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-link ${dragging ? "border-link bg-copy-2" : "border-line-strong hover:bg-copy-2"}`}>
        <input id={id} ref={inputRef} type="file" required={required} accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          aria-describedby={`${id}-hint`} onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
          className="absolute inset-0 size-full cursor-pointer opacity-0" />
        <span aria-hidden="true" className="mb-1 grid size-10 place-items-center rounded-lg border border-line bg-surface text-ink">
          <CloudUpload width={20} height={20} />
        </span>
        <p className="text-sm text-ink">
          {fileName ? <span className="font-medium">{fileName}</span> : <><span className="font-medium text-link">Click to upload</span> or drag and drop {what}</>}
        </p>
        <p id={`${id}-hint`} className="text-xs text-slate">{fileName ? "Click or drop another file to replace it." : "JPG, PNG, WebP or PDF, up to 6 MB."}</p>
      </div>
    </div>
  );
}
