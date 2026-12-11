"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { btnPrimary, card, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { recordWriteOff } from "./write-off-actions";
import { uploadPhoto } from "./upload";
import { DateField, label, section, SectionHead, UploadBox } from "./form-parts";

// INV-7: one item's write-off: the quantity, the date, a required reason and a required photo.
export function WriteOffForm({ item, unit, today }: { item: string; unit: string; today: string }) {
  const id = useId();
  const router = useRouter();
  const [result, setResult] = useState<FormResult>({});
  const [pending, startTransition] = useTransition();
  const [round, setRound] = useState(0);
  const writeOffId = useRef<string>(null);
  const uploaded = useRef(new WeakMap<File, string>());
  const photo = useRef<HTMLInputElement>(null);

  function save(form: FormData) {
    startTransition(async () => {
      try {
        const file = photo.current?.files?.[0];
        // No file: the action says to attach one.
        const path = file ? uploaded.current.get(file) ?? await uploadPhoto(file) : "";
        if (file) uploaded.current.set(file, path);
        writeOffId.current ??= crypto.randomUUID();
        const saved = await recordWriteOff(writeOffId.current, item, path, form);
        setResult(saved);
        if (saved.ok) {
          writeOffId.current = null;
          setRound((r) => r + 1);
          router.refresh();
        }
      } catch (error) {
        setResult({ error: error instanceof Error ? error.message : "Couldn't save the write-off. Try again." });
      }
    });
  }

  return (
    <form key={round} onSubmit={(e) => { e.preventDefault(); if (!pending) save(new FormData(e.currentTarget)); }} className={`${card} px-5 py-5`}>
      <fieldset disabled={pending}>
        <section aria-labelledby={`${id}-details-h`} className={section}>
          <SectionHead id={`${id}-details-h`} title="Details" sub="Not after today, and never more than the stock there was on any date since" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-quantity`} className={label}>Quantity ({unit})</label>
              <input id={`${id}-quantity`} name="quantity" type="number" required min="0.01" step="0.01" inputMode="decimal" autoComplete="off"
                className={`${input} text-right tabular-nums`} />
            </div>
            <DateField id={`${id}-date`} title="Date written off" today={today} />
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-reason`} className={label}>Reason</label>
              <input id={`${id}-reason`} name="reason" required maxLength={200} autoComplete="off" placeholder="Cracked in the rack" className={input} />
            </div>
          </div>
        </section>

        <section aria-labelledby={`${id}-photo-h`} className={section}>
          <UploadBox id={`${id}-photo`} title={<span id={`${id}-photo-h`}>Photo</span>} inputRef={photo} required what="a photo of the damaged stock" />
        </section>

        {result.error ? <p role="alert" className="mt-4 text-sm text-danger">{result.error}</p> : null}
        {result.ok ? <p role="status" className="mt-4 text-sm text-ink">{result.ok}</p> : null}
        <div className="mt-4 flex justify-end">
          <button type="submit" className={btnPrimary}>{pending ? "Saving…" : "Save write-off"}</button>
        </div>
      </fieldset>
    </form>
  );
}
