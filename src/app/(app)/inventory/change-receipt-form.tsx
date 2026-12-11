"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Box, DeliveryTruck, Hashtag, Page, Shop, User, Xmark } from "iconoir-react";
import { useRouter } from "next/navigation";
import { ChoiceField } from "@/components/choice-select";
import { btnPrimary, card, input, nameLink } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import type { FormResult } from "@/lib/forms";
import { lineTotal, unitPrice } from "@/lib/inventory";
import { formatPeso } from "@/lib/money";
import { changeReceipt } from "./actions";
import { uploadPhoto } from "./upload";
import { DateField, label, numberBadge, RadioCards, removeButton, section, SectionHead, UploadBox, wide } from "./form-parts";

type Receipt = {
  id: string; movedOn: string; supplierId: string | null; proofKind: string | null; proofNumber: string | null; photoPath: string | null;
  employeeId: string | null; deliveredBy: string | null; deliveredByName: string | null;
  // lockedOn: the date of the count that locks the line's item and quantity, or null.
  lines: { id: string; itemId: string; item: string; unit: string; quantity: string; total: string | null; lockedOn: string | null }[];
};

const proofKinds = ["Sales invoice", "Official receipt", "Other receipt"].map((k) => ({ value: k, label: k }));
const isAmount = (v: string) => /^\d{1,10}(\.\d{1,2})?$/.test(v.trim());
const readOnly = `${input} bg-copy-2`;
// Receive Items' line. A line is never added here.
const row = "grid gap-3 border-t border-rule pt-4 first:border-0 first:pt-0 sm:grid-cols-2 xl:grid-cols-[1.75rem_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_3rem] xl:items-start";

// INV-9: Change on a saved receipt, with Receive Items' fields. A line moves to another item, or a wrong line is
// removed while another stays. A count since the receipt was recorded locks its date, items and quantities;
// the price, supplier, proof and people stay changeable.
export function ChangeReceiptForm({ receipt, lockedOn, items, suppliers, employees, today, back }: {
  receipt: Receipt; lockedOn: string | null; items: { id: string; label: string; unit: string; hint: string }[];
  suppliers: { id: string; name: string }[]; employees: { id: string; name: string }[]; today: string; back: string;
}) {
  const id = useId();
  const router = useRouter();
  const [result, setResult] = useState<FormResult>({});
  const [pending, startTransition] = useTransition();
  const [lines, setLines] = useState(receipt.lines.map((l) => ({ ...l, price: l.total ?? "", priceIs: "total" as "total" | "each" })));
  const [removed, setRemoved] = useState<string[]>([]);
  const itemChoices = items.map((i) => ({ value: i.id, label: i.label, hint: i.hint }));
  const [deliveredFrom, setDeliveredFrom] = useState<"rider" | "outside">(receipt.deliveredByName ? "outside" : "rider");
  const [chosen, setChosen] = useState({ supplier: receipt.supplierId ?? "", receivedBy: receipt.employeeId ?? "", deliveredBy: receipt.deliveredBy ?? "", proofKind: receipt.proofKind ?? "" });
  const uploaded = useRef(new WeakMap<File, string>());
  const photo = useRef<HTMLInputElement>(null);
  const people = employees.map((e) => ({ value: e.id, label: e.name }));
  const choose = (key: keyof typeof chosen) => (value: string) => setChosen((c) => ({ ...c, [key]: value }));
  const setLine = (key: string, change: Partial<(typeof lines)[number]>) => setLines((ls) => ls.map((l) => (l.id === key ? { ...l, ...change } : l)));
  const lockNote = (on: string | null) => (on ? `Locked by the count on ${on}.` : null);
  const locked = lockNote(lockedOn);
  const allLocked = lines.every((l) => l.lockedOn);

  // The pickers post hidden inputs, which have no native check.
  function pickerError() {
    if (!chosen.supplier) return "Choose the supplier.";
    if (deliveredFrom === "rider" && !chosen.deliveredBy) return "Choose the rider who delivered the stock.";
    if (!chosen.receivedBy) return "Choose who received the stock.";
    if (!chosen.proofKind) return "Choose the proof of purchase.";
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
        const saved = await changeReceipt(receipt.id, path, form);
        setResult(saved);
        // Replace, so Back from the list doesn't open the form again.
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
        const error = pickerError();
        if (error) return setResult({ error });
        save(new FormData(event.currentTarget));
      }}
      className={`${card} px-5 py-5`}
    >
      <fieldset disabled={pending}>
        <section aria-labelledby={`${id}-items-h`} className={section}>
          <SectionHead id={`${id}-items-h`} title="Items"
            sub={allLocked ? "Fix a price. The items and quantities are locked." : "Fix an item, quantity or price, or remove a wrong line."} />
          {removed.map((line) => <input key={line} type="hidden" name="removed" value={line} />)}
          <div className="grid gap-4">
            {lines.map((line, n) => {
              const ready = isAmount(line.price) && isAmount(line.quantity) && Number(line.quantity) > 0;
              const total = ready ? lineTotal(line.price, line.quantity, line.priceIs) : null;
              const at = `${id}-line-${line.id}`;
              const lineLocked = lockNote(line.lockedOn);
              const unit = items.find((i) => i.id === line.itemId)?.unit ?? line.unit;
              return (
                <fieldset key={line.id} className={row}>
                  <legend className="sr-only">Item {n + 1}</legend>
                  <span aria-hidden="true" className={`${numberBadge} sm:col-span-2 xl:col-span-1 xl:mt-9`}>{n + 1}</span>
                  <input type="hidden" name="line" value={line.id} />
                  <div className="sm:col-span-2 xl:col-span-1">
                    <label htmlFor={`${at}-item`} className={label}>Item</label>
                    {lineLocked ? (
                      <>
                        <input id={`${at}-item`} value={line.item} readOnly aria-describedby={`${at}-locked`} className={readOnly} />
                        <input type="hidden" name="item" value={line.itemId} />
                      </>
                    ) : (
                      <ChoiceField id={`${at}-item`} name="item" label={`Item ${n + 1}`} placeholder="Choose an item" icon={<Box width={16} height={16} strokeWidth={1.5} />}
                        choices={itemChoices} search defaultValue={line.itemId} onChange={(itemId) => setLine(line.id, { itemId })} className="h-12! text-sm!" />
                    )}
                  </div>
                  <div>
                    <label htmlFor={`${at}-quantity`} className={label}>Quantity ({unit})</label>
                    <input id={`${at}-quantity`} name="quantity" type="number" required min="0.01" step="0.01" inputMode="decimal"
                      readOnly={!!lineLocked} aria-describedby={lineLocked ? `${at}-locked` : undefined}
                      value={line.quantity} onChange={(e) => setLine(line.id, { quantity: e.target.value })}
                      className={`${lineLocked ? readOnly : input} text-right tabular-nums`} />
                    {lineLocked ? <p id={`${at}-locked`} className="mt-1 text-xs text-slate">{lineLocked}</p> : null}
                  </div>
                  <div>
                    <label htmlFor={`${at}-price`} className={label}>Price</label>
                    <div className="relative">
                      <span aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 text-sm text-slate">₱</span>
                      <input id={`${at}-price`} name="total" type="number" required min="0" step="0.01" inputMode="decimal" placeholder="0.00"
                        value={line.price} onChange={(e) => setLine(line.id, { price: e.target.value })} className={`${input} pl-7 text-right tabular-nums`} />
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`${at}-price-is`} className={label}>Price is for</label>
                    <select id={`${at}-price-is`} name="priceIs" value={line.priceIs}
                      onChange={(e) => setLine(line.id, { priceIs: e.target.value as "total" | "each" })} className={input}>
                      <option value="total">All of them</option>
                      <option value="each">Each one</option>
                    </select>
                  </div>
                  {/* xl:mt-6.5 sets it level with the fields, as on Receive Items. */}
                  <button type="button" disabled={lines.length === 1 || !!lineLocked}
                    onClick={() => { setLines((ls) => ls.filter((l) => l.id !== line.id)); setRemoved((r) => [...r, line.id]); }}
                    aria-label={`Remove item ${n + 1}`} title={lineLocked ?? (lines.length === 1 ? "A receipt keeps one line. Cancel it instead." : "Remove this line")}
                    className={`${removeButton} xl:mt-6.5`}>
                    <Xmark width={20} height={20} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <p className={`${wide} text-sm text-slate`} aria-live="polite">
                    {total === null ? "Enter the quantity and price."
                      : line.priceIs === "each" ? <>Line total <span className="tabular-nums text-ink">{formatPeso(total)}</span></>
                      : <>Unit price <span className="tabular-nums text-ink">{formatPeso(unitPrice(total, line.quantity))}</span></>}
                  </p>
                </fieldset>
              );
            })}
          </div>
        </section>

        <section aria-labelledby={`${id}-delivery-h`} className={section}>
          <SectionHead id={`${id}-delivery-h`} title="Delivery Details" sub="Supplier source, arrival date, courier method and receiving staff" />
          <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
            <div>
              <label htmlFor={`${id}-supplier`} className={label}>Supplier</label>
              <ChoiceField id={`${id}-supplier`} name="supplier" label="Supplier" placeholder="Choose the supplier" icon={<Shop width={16} height={16} strokeWidth={1.5} />}
                choices={suppliers.map((s) => ({ value: s.id, label: s.name }))} search defaultValue={chosen.supplier} onChange={choose("supplier")} className="h-12! text-sm!" />
            </div>
            {locked ? (
              <div>
                <label htmlFor={`${id}-date`} className={label}>Date received</label>
                <input id={`${id}-date`} value={formatDate(receipt.movedOn)} readOnly aria-describedby={`${id}-date-locked`} className={readOnly} />
                <input type="hidden" name="date" value={receipt.movedOn} />
                <p id={`${id}-date-locked`} className="mt-1 text-xs text-slate">{locked}</p>
              </div>
            ) : <DateField id={`${id}-date`} title="Date received" today={today} start={receipt.movedOn} />}
            <fieldset>
              <legend className={label}>Delivered by</legend>
              <div className="mb-3">
                <RadioCards name="deliveredFrom" value={deliveredFrom} onChange={setDeliveredFrom}
                  choices={[["rider", "Our rider", "One of our employees"], ["outside", "Outside delivery", "Supplier's truck or a courier"]] as const} />
              </div>
              {/* A key per branch, so React never turns one input into the other. */}
              {deliveredFrom === "rider" ? (
                <ChoiceField key="rider" id={`${id}-delivered`} name="deliveredBy" label="Delivered by" placeholder="Choose the rider"
                  icon={<User width={16} height={16} strokeWidth={1.5} />}
                  choices={people} search defaultValue={chosen.deliveredBy} onChange={choose("deliveredBy")} className="h-12! text-sm!" />
              ) : (
                <div key="outside" className="relative">
                  <DeliveryTruck width={16} height={16} strokeWidth={1.5} aria-hidden="true" className="pointer-events-none absolute top-4 left-3 text-slate" />
                  <input name="deliveredByName" required maxLength={120} autoComplete="off" aria-label="Outside delivery" defaultValue={receipt.deliveredByName ?? ""}
                    placeholder="Such as the supplier's truck or Lalamove" className={`${input} pl-9`} />
                </div>
              )}
            </fieldset>
            <div>
              <label htmlFor={`${id}-employee`} className={label}>Received by</label>
              <ChoiceField id={`${id}-employee`} name="employee" label="Received by" placeholder="Choose an employee"
                icon={<User width={16} height={16} strokeWidth={1.5} />}
                choices={people} search defaultValue={chosen.receivedBy} onChange={choose("receivedBy")} className="h-12! text-sm!" />
            </div>
          </div>
        </section>

        <section aria-labelledby={`${id}-proof-h`} className={section}>
          <SectionHead id={`${id}-proof-h`} title="Proof of purchase" sub="Attach receipt details and scan/photo for accounting audit" />
          <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
            <div>
              <label htmlFor={`${id}-proof`} className={label}>Kind</label>
              <ChoiceField id={`${id}-proof`} name="proofKind" label="Proof of purchase" placeholder="Choose the kind" icon={<Page width={16} height={16} strokeWidth={1.5} />}
                choices={proofKinds} defaultValue={chosen.proofKind} onChange={choose("proofKind")} className="h-12! text-sm!" />
            </div>
            <div>
              <label htmlFor={`${id}-number`} className={label}>Number</label>
              <div className="relative">
                <Hashtag width={16} height={16} strokeWidth={1.5} aria-hidden="true" className="pointer-events-none absolute top-4 left-3 text-slate" />
                <input id={`${id}-number`} name="proofNumber" required maxLength={60} autoComplete="off" defaultValue={receipt.proofNumber ?? ""}
                  placeholder="As printed on the receipt" className={`${input} pl-9`} />
              </div>
            </div>
            <div className="sm:col-span-2">
              <UploadBox id={`${id}-photo`} title={<>Photo or PDF <span className="font-normal text-slate">(only to replace it)</span></>} inputRef={photo} what="a new photo" />
              {receipt.photoPath ? (
                <a href={`/inventory/files/${receipt.photoPath}`} target="_blank" rel="noopener" className={`${nameLink} mt-2 inline-block text-sm`}>View the current photo</a>
              ) : null}
            </div>
          </div>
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
