"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { btnPrimary, card, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { recordReturn } from "./actions";
import { uploadPhoto } from "./upload";
import { DateField, label, section, SectionHead, UploadBox } from "./form-parts";

type Line = { itemId: string; name: string; unit: string; quantity: string; left: string };

const amount = (q: string) => Number(q).toLocaleString("en-US", { maximumFractionDigits: 2 });

// INV-7: a quantity for each item on the receipt or release, the clicked item first,
// then the date, an optional reason and an optional photo. Blank quantities are left out.
export function ReturnForm({ source, lines, clicked, today }: {
  source: { id: string; kind: "Receipt" | "Release" }; lines: Line[]; clicked: string | null; today: string;
}) {
  const id = useId();
  const router = useRouter();
  const [result, setResult] = useState<FormResult>({});
  const [pending, startTransition] = useTransition();
  const [round, setRound] = useState(0);
  const returnId = useRef<string>(null);
  const uploaded = useRef(new WeakMap<File, string>());
  const photo = useRef<HTMLInputElement>(null);
  const shown = lines.toSorted((a, b) => Number(b.itemId === clicked) - Number(a.itemId === clicked));
  const what = source.kind === "Receipt" ? "receipt" : "release";

  function save(form: FormData) {
    startTransition(async () => {
      try {
        const file = photo.current?.files?.[0];
        let path: string | null = null;
        if (file) {
          path = uploaded.current.get(file) ?? await uploadPhoto(file);
          uploaded.current.set(file, path);
        }
        returnId.current ??= crypto.randomUUID();
        const saved = await recordReturn(returnId.current, source.id, path, form);
        setResult(saved);
        if (saved.ok) {
          returnId.current = null;
          setRound((r) => r + 1);
          router.refresh();
        }
      } catch (error) {
        setResult({ error: error instanceof Error ? error.message : "Couldn't save the return. Try again." });
      }
    });
  }

  return (
    // noValidate: the refusal for too much comes from the database, naming the item.
    <form key={round} noValidate onSubmit={(e) => { e.preventDefault(); if (!pending) save(new FormData(e.currentTarget)); }} className={`${card} px-5 py-5`}>
      <fieldset disabled={pending}>
        <section aria-labelledby={`${id}-items-h`} className={section}>
          <SectionHead id={`${id}-items-h`} title="Items returned" sub={`Every item on this ${what}. Leave the ones not coming back blank.`} />
          <div className="grid gap-3">
            {shown.map((l) => {
              const closed = Number(l.left) <= 0;
              return (
                <div key={l.itemId} className="grid gap-3 border-t border-rule pt-3 first:border-0 first:pt-0 sm:grid-cols-[2fr_1fr] sm:items-end">
                  {/* A closed line posts nothing, so items and quantities stay in step. */}
                  {closed ? null : <input type="hidden" name="item" value={l.itemId} />}
                  <div className="text-sm">
                    <div className="text-ink">{l.name}</div>
                    <div className="text-xs text-slate tabular-nums">
                      {closed ? `All ${amount(l.quantity)} ${l.unit} came back already` : `${amount(l.left)} of ${amount(l.quantity)} ${l.unit} left to return`}
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`${id}-${l.itemId}`} className={label}>Quantity<span className="sr-only"> of {l.name}</span> ({l.unit})</label>
                    <input id={`${id}-${l.itemId}`} name={closed ? undefined : "quantity"} disabled={closed} autoFocus={l.itemId === clicked && !closed}
                      type="number" min="0" max={l.left} step="0.01" inputMode="decimal" autoComplete="off"
                      className={`${input} text-right tabular-nums disabled:bg-copy-2`} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section aria-labelledby={`${id}-details-h`} className={section}>
          <SectionHead id={`${id}-details-h`} title="Details" sub={`Not before the ${what} date or after today`} />
          <div className="grid gap-4 sm:grid-cols-2">
            <DateField id={`${id}-date`} title="Date returned" today={today} />
            <div>
              <label htmlFor={`${id}-reason`} className={label}>Reason (optional)</label>
              <input id={`${id}-reason`} name="reason" maxLength={200} autoComplete="off"
                placeholder={source.kind === "Receipt" ? "Torn roll" : "Left over from the job"} className={input} />
            </div>
          </div>
        </section>

        <section aria-labelledby={`${id}-photo-h`} className={section}>
          <UploadBox id={`${id}-photo`} title={<span id={`${id}-photo-h`}>Photo (optional)</span>} inputRef={photo} what="a photo of the returned stock" />
        </section>

        {result.error ? <p role="alert" className="mt-4 text-sm text-danger">{result.error}</p> : null}
        {result.ok ? <p role="status" className="mt-4 text-sm text-ink">{result.ok}</p> : null}
        <div className="mt-4 flex justify-end">
          <button type="submit" className={btnPrimary}>{pending ? "Saving…" : "Save return"}</button>
        </div>
      </fieldset>
    </form>
  );
}
