"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Hashtag, Plus, User, Xmark } from "iconoir-react";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import { ChoiceField } from "@/components/choice-select";
import { ComboField } from "@/components/combo-field";
import { btnOutline, btnPrimary, card, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { recordRelease } from "./actions";
import { uploadPhoto } from "./upload";
import { DateField, label, numberBadge, RadioCards, removeButton, row, secondRow, section, SectionHead, UploadBox, wide } from "./form-parts";

type Item = { id: string; name: string; size: string | null; unit: string; category: string; stockroom: string; balance: string };
type Line = { key: string; name: string; quantity: string };
type Stockroom = "Materials" | "Office";

const stockrooms = [["Materials", "Materials stockroom", "Job materials, needs a job order number"], ["Office", "Office stockroom", "Office use"]] as const;
// The first line has a fixed key, so the server and browser render the same ids.
const newLine = (key: string = crypto.randomUUID()): Line => ({ key, name: "", quantity: "" });
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isQuantity = (v: string) => /^\d{1,10}(\.\d{1,2})?$/.test(v.trim()) && Number(v) > 0;
const amount = (q: Decimal.Value) => Number(q).toLocaleString("en-US", { maximumFractionDigits: 2 });

// INV-6: Release Items records a release on one page: items, release details, then the signed slip.
export function ReleaseItemsForm({ items, employees, today }: { items: Item[]; employees: { id: string; name: string }[]; today: string }) {
  const id = useId();
  const router = useRouter();
  const [result, setResult] = useState<FormResult>({});
  const [pending, startTransition] = useTransition();
  const [stockroom, setStockroom] = useState<Stockroom>("Materials");
  const [lines, setLines] = useState<Line[]>([newLine("first")]);
  const [takenBy, setTakenBy] = useState("");
  const [round, setRound] = useState(0);
  const releaseId = useRef<string>(null);
  const uploaded = useRef(new WeakMap<File, string>());
  const photo = useRef<HTMLInputElement>(null);
  const choices = items.filter((i) => i.stockroom === stockroom);
  const itemOptions = choices.map((i) => ({ label: i.name, hint: `${i.category} · ${i.unit} · ${amount(i.balance)} left` }));
  const setLine = (key: string, change: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...change } : l)));
  const findItem = (name: string) => choices.find((i) => sameName(i.name, name));

  // The pickers post hidden inputs, which have no native check.
  function pickerError() {
    if (lines.some((l) => !findItem(l.name))) return `Choose a saved item from the ${stockroom} stockroom on every line.`;
    if (!takenBy) return "Choose who took the stock.";
    return null;
  }

  function save(form: FormData) {
    startTransition(async () => {
      try {
        const file = photo.current?.files?.[0];
        let path: string | null = null;
        if (file) {
          path = uploaded.current.get(file) ?? await uploadPhoto(file);
          uploaded.current.set(file, path);
        }
        releaseId.current ??= crypto.randomUUID();
        const saved = await recordRelease(releaseId.current, path, form);
        setResult(saved);
        if (saved.ok) {
          releaseId.current = null;
          setLines([newLine("first")]);
          setTakenBy("");
          setRound((r) => r + 1);
          router.refresh();
        }
      } catch (error) {
        setResult({ error: error instanceof Error ? error.message : "Couldn't save. Try again." });
      }
    });
  }

  return (
    <form
      key={round}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || !event.currentTarget.reportValidity()) return;
        const error = pickerError();
        if (error) return setResult({ error });
        save(new FormData(event.currentTarget));
      }}
      className={`${card} px-5 py-5`}
    >
      <fieldset disabled={pending}>
        <section aria-labelledby={`${id}-items-h`} className={section}>
          <SectionHead id={`${id}-items-h`} title="Items" sub="Choose the stockroom, then add one or more items" />
          <fieldset className="mb-5 sm:max-w-2xl">
            <legend className={label}>Stockroom</legend>
            <RadioCards name="stockroom" value={stockroom} onChange={setStockroom} choices={stockrooms} />
          </fieldset>
          <div className="grid gap-4">
            {lines.map((line, n) => {
              const item = findItem(line.name);
              const at = `${id}-line-${line.key}`;
              const left = item && isQuantity(line.quantity) ? new Decimal(item.balance).minus(line.quantity) : null;
              return (
                <fieldset key={line.key} className={row}>
                  <legend className="sr-only">Item {n + 1}</legend>
                  <span aria-hidden="true" className={`${numberBadge} sm:col-span-2 xl:col-span-1 xl:mt-9`}>{n + 1}</span>
                  <input type="hidden" name="item" value={item?.id ?? ""} />
                  <div>
                    <label htmlFor={`${at}-name`} className={label}>Item</label>
                    <ComboField id={`${at}-name`} name="itemName" value={line.name} onChange={(v) => setLine(line.key, { name: v })}
                      options={itemOptions} required maxLength={120} placeholder="Search saved items" />
                  </div>
                  <div>
                    <label htmlFor={`${at}-size`} className={label}>Size</label>
                    <input id={`${at}-size`} value={item ? item.size ?? "—" : ""} readOnly tabIndex={-1} className={`${input} bg-copy-2`} />
                  </div>
                  <div>
                    <label htmlFor={`${at}-category`} className={label}>Category</label>
                    <input id={`${at}-category`} value={item?.category ?? ""} readOnly tabIndex={-1} className={`${input} bg-copy-2`} />
                  </div>
                  <div>
                    <label htmlFor={`${at}-unit`} className={label}>Unit</label>
                    <input id={`${at}-unit`} value={item?.unit ?? ""} readOnly tabIndex={-1} className={`${input} bg-copy-2`} />
                  </div>
                  <div className={secondRow}>
                    <div>
                      <label htmlFor={`${at}-balance`} className={label}>Available stock</label>
                      <input id={`${at}-balance`} value={item ? amount(item.balance) : ""} readOnly tabIndex={-1} className={`${input} bg-copy-2 text-right tabular-nums`} />
                    </div>
                    <div>
                      <label htmlFor={`${at}-quantity`} className={label}>Quantity</label>
                      <input id={`${at}-quantity`} name="quantity" type="number" required min="0.01" step="0.01" inputMode="decimal"
                        value={line.quantity} onChange={(e) => setLine(line.key, { quantity: e.target.value })} className={`${input} text-right tabular-nums`} />
                    </div>
                  </div>
                  {/* xl:mt-6.5 sets it level with the fields: the label line is 1.25rem plus its 0.375rem gap. */}
                  <button type="button" onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))} disabled={lines.length === 1}
                    aria-label={`Remove item ${n + 1}`} title="Remove this item" className={`${removeButton} xl:col-start-6 xl:row-start-1 xl:mt-6.5`}>
                    <Xmark width={20} height={20} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  {/* INV-6: the database refuses a release past the balance; this says so before saving. */}
                  <p className={`${wide} text-sm ${left?.isNegative() ? "text-danger" : "text-slate"}`} aria-live="polite">
                    {!item ? (line.name.trim() ? `Not a saved item in the ${stockroom} stockroom. Pick one from the list.` : "Choose an item and enter the quantity.")
                      : !left ? "Enter the quantity."
                      : left.isNegative() ? `Only ${amount(item.balance)} ${item.unit} in stock. Lower the quantity.`
                      : <><span className="tabular-nums text-ink">{amount(left)}</span> {item.unit} left after this</>}
                  </p>
                </fieldset>
              );
            })}
            <div>
              <button type="button" onClick={() => setLines((ls) => [...ls, newLine()])} className={btnOutline}>
                <Plus width={16} height={16} strokeWidth={1.5} aria-hidden="true" /> Add another item
              </button>
            </div>
          </div>
        </section>

        <section aria-labelledby={`${id}-release-h`} className={section}>
          <SectionHead id={`${id}-release-h`} title="Release Details"
            sub={stockroom === "Materials" ? "Release date, who took the stock and the job order it's for" : "Release date and who took the stock"} />
          <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
            <DateField id={`${id}-date`} title="Date released" today={today} />
            <div>
              <label htmlFor={`${id}-employee`} className={label}>Taken by</label>
              <ChoiceField id={`${id}-employee`} name="employee" label="Taken by" placeholder="Choose an employee"
                icon={<User width={16} height={16} strokeWidth={1.5} />}
                choices={employees.map((e) => ({ value: e.id, label: e.name }))} search defaultValue={takenBy} onChange={setTakenBy} className="h-12! text-sm!" />
            </div>
            {stockroom === "Materials" ? (
              <div>
                <label htmlFor={`${id}-job`} className={label}>Job order number</label>
                <div className="relative">
                  <Hashtag width={16} height={16} strokeWidth={1.5} aria-hidden="true" className="pointer-events-none absolute top-4 left-3 text-slate" />
                  <input id={`${id}-job`} name="jobOrder" required maxLength={60} autoComplete="off" placeholder="Such as JO-2026-118" className={`${input} pl-9`} />
                </div>
              </div>
            ) : <input type="hidden" name="jobOrder" value="" />}
          </div>
        </section>

        <section aria-labelledby={`${id}-slip-h`} className={section}>
          <SectionHead id={`${id}-slip-h`} title="Signed slip" sub="A photo of the slip the employee signed, if there is one" />
          <UploadBox id={`${id}-photo`} title={<>Photo or PDF <span className="font-normal text-slate">(optional)</span></>} inputRef={photo} what="the signed slip" />
        </section>

        <div className="grid gap-3 pt-5">
          {result.error ? <p role="alert" className="rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">{result.error}</p> : null}
          {result.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
          <div className="flex justify-end">
            <button type="submit" className={btnPrimary}>{pending ? "Saving…" : "Save"}</button>
          </div>
        </div>
      </fieldset>
    </form>
  );
}
