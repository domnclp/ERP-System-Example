"use client";

import { useId, useRef, useState, useTransition } from "react";
import { DeliveryTruck, Hashtag, MapPin, Page, Phone, Plus, Shop, User, Xmark } from "iconoir-react";
import { useRouter } from "next/navigation";
import { ChoiceField } from "@/components/choice-select";
import { ComboField } from "@/components/combo-field";
import { FieldError } from "@/components/field-error";
import { btnOutline, btnPrimary, card, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { lineTotal, similarItems, unitPrice } from "@/lib/inventory";
import { formatPeso } from "@/lib/money";
import { recordReceipt } from "./actions";
import { uploadPhoto } from "./upload";
import { DateField, label, numberBadge, RadioCards, removeButton, row, secondRow, section, SectionHead, UploadBox, wide } from "./form-parts";

type Item = { id: string; name: string; size: string | null; unit: string; category: string };
type Category = { id: string; name: string; stockroom: string };
type Supplier = { name: string; hasAddress: boolean };
type Line = { key: string; name: string; size: string; quantity: string; price: string; priceIs: "total" | "each"; category: string; unit: string };


const proofKinds = ["Sales invoice", "Official receipt", "Other receipt"].map((k) => ({ value: k, label: k }));
// The first line has a fixed key, so the server and browser render the same ids.
const newLine = (key: string = crypto.randomUUID()): Line => ({ key, name: "", size: "", quantity: "", price: "", priceIs: "total", category: "", unit: "" });
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isAmount = (v: string) => /^\d{1,10}(\.\d{1,2})?$/.test(v.trim());
const NO_CHOICES = { receivedBy: "", deliveredBy: "", proofKind: "" };

// INV-5: Receive Items records a receipt on one page: items, delivery, then proof of purchase.
export function ReceiveItemsForm({ items, categories, suppliers, units, employees, lastPrices, today }: {
  items: Item[]; categories: Category[]; suppliers: Supplier[]; units: string[]; employees: { id: string; name: string }[]; lastPrices: Record<string, string>; today: string;
}) {
  const id = useId();
  const router = useRouter();
  const [result, setResult] = useState<FormResult>({});
  const [pending, startTransition] = useTransition();
  const [lines, setLines] = useState<Line[]>([newLine("first")]);
  const [supplier, setSupplier] = useState("");
  const [deliveredFrom, setDeliveredFrom] = useState<"rider" | "outside">("rider");
  const [deliveredName, setDeliveredName] = useState("");
  const [chosen, setChosen] = useState(NO_CHOICES);
  const [round, setRound] = useState(0);
  const receiptId = useRef<string>(null);
  const uploaded = useRef(new WeakMap<File, string>());
  const photo = useRef<HTMLInputElement>(null);
  const people = employees.map((e) => ({ value: e.id, label: e.name }));
  const itemOptions = items.map((i) => ({ label: i.name, hint: `${i.category} · ${i.unit}` }));
  const unitOptions = units.map((u) => ({ label: u }));
  const supplierOptions = suppliers.map((s) => ({ label: s.name }));
  // INV-5: a new supplier, or a saved one with no address yet, gives its details here.
  const askDetails = supplier.trim() !== "" && !suppliers.find((s) => sameName(s.name, supplier))?.hasAddress;
  const formError = result.error ?? (askDetails ? undefined : Object.values(result.fields ?? {})[0]);
  const categoryChoices = categories.map((c) => ({ value: c.id, label: `${c.name} · ${c.stockroom}` }));
  const setLine = (key: string, change: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...change } : l)));
  const choose = (key: keyof typeof chosen) => (value: string) => setChosen((c) => ({ ...c, [key]: value }));
  const findItem = (name: string) => items.find((i) => sameName(i.name, name));

  // The pickers post hidden inputs, which have no native check.
  function pickerError() {
    if (lines.some((l) => !findItem(l.name) && !l.category)) return "Choose a category for each new item.";
    if (deliveredFrom === "rider" && !chosen.deliveredBy) return "Choose the rider who delivered the stock.";
    if (!chosen.receivedBy) return "Choose who received the stock.";
    if (!chosen.proofKind) return "Choose the proof of purchase.";
    return null;
  }

  async function upload(file: File) {
    const saved = uploaded.current.get(file);
    if (saved) return saved;
    const path = await uploadPhoto(file);
    uploaded.current.set(file, path);
    return path;
  }

  function save(form: FormData) {
    startTransition(async () => {
      try {
        const file = photo.current?.files?.[0];
        if (!file) return setResult({ error: "Attach a photo or PDF of the proof of purchase." });
        receiptId.current ??= crypto.randomUUID();
        const saved = await recordReceipt(receiptId.current, await upload(file), form);
        setResult(saved);
        if (saved.ok) {
          receiptId.current = null;
          setLines([newLine("first")]);
          setSupplier("");
          setDeliveredFrom("rider");
          setDeliveredName("");
          setChosen(NO_CHOICES);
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
          <SectionHead id={`${id}-items-h`} title="Items" sub="Add one or more items" />
          <div className="grid gap-4">
            {lines.map((line, n) => {
              const item = findItem(line.name);
              const isNew = !item && line.name.trim() !== "";
              const similar = isNew ? similarItems(line.name, items.map((i) => i.name)) : [];
              const ready = isAmount(line.price) && isAmount(line.quantity) && Number(line.quantity) > 0;
              const total = ready ? lineTotal(line.price, line.quantity, line.priceIs) : null;
              const last = item ? lastPrices[item.id] : undefined;
              // INV-13: the last unit price shows greyed in the empty field, as the whole line's price when that's what's asked.
              const hint = !last ? "0.00" : line.priceIs === "total" && isAmount(line.quantity) && Number(line.quantity) > 0
                ? lineTotal(last, line.quantity, "each") : last;
              const at = `${id}-line-${line.key}`;
              return (
                <fieldset key={line.key} className={row}>
                  <legend className="sr-only">Item {n + 1}</legend>
                  <span aria-hidden="true" className={`${numberBadge} sm:col-span-2 xl:col-span-1 xl:mt-9`}>{n + 1}</span>
                  <input type="hidden" name="item" value={item?.id ?? ""} />
                  <div>
                    <label htmlFor={`${at}-name`} className={label}>Item</label>
                    <ComboField id={`${at}-name`} name="name" value={line.name} onChange={(v) => setLine(line.key, { name: v })}
                      options={itemOptions} required maxLength={120} placeholder="Search or type a new item" newNote="New item" />
                  </div>
                  {/* INV-4: a saved item shows its size; a new item can take one. */}
                  <div>
                    <label htmlFor={`${at}-size`} className={label}>Size</label>
                    {item ? (
                      <input key="saved" id={`${at}-size`} name="size" value={item.size ?? ""} placeholder="No size" readOnly title="Saved with this item" className={`${input} bg-copy-2`} />
                    ) : (
                      <input key="new" id={`${at}-size`} name="size" value={line.size} onChange={(e) => setLine(line.key, { size: e.target.value })}
                        maxLength={40} autoComplete="off" placeholder="Optional" className={input} />
                    )}
                  </div>
                  {/* A saved item keeps its category and unit. A key per branch, so React never swaps one field for the other. */}
                  <div>
                    <label htmlFor={`${at}-category`} className={label}>Category</label>
                    {item ? (
                      <input key="saved" id={`${at}-category`} value={item.category} readOnly title="Saved with this item" className={`${input} bg-copy-2`} />
                    ) : (
                      <ChoiceField key="new" id={`${at}-category`} name="category" label="Category" placeholder="Choose a category"
                        choices={categoryChoices} defaultValue={line.category} onChange={(v) => setLine(line.key, { category: v })} className="h-12! text-sm!" />
                    )}
                  </div>
                  <div>
                    <label htmlFor={`${at}-unit`} className={label}>Unit</label>
                    {item ? (
                      <input key="saved" id={`${at}-unit`} name="unit" value={item.unit} readOnly title="Saved with this item" className={`${input} bg-copy-2`} />
                    ) : (
                      <ComboField key="new" id={`${at}-unit`} name="unit" value={line.unit} onChange={(v) => setLine(line.key, { unit: v })}
                        options={unitOptions} required maxLength={40} placeholder="Such as piece" newNote="New unit" />
                    )}
                  </div>
                  <div className={secondRow}>
                    <div>
                      <label htmlFor={`${at}-quantity`} className={label}>Quantity</label>
                      <input id={`${at}-quantity`} name="quantity" type="number" required min="0.01" step="0.01" inputMode="decimal"
                        value={line.quantity} onChange={(e) => setLine(line.key, { quantity: e.target.value })} className={`${input} text-right tabular-nums`} />
                    </div>
                    <div>
                      <label htmlFor={`${at}-price`} className={label}>Price</label>
                      <div className="relative">
                        <span aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 text-sm text-slate">₱</span>
                        <input id={`${at}-price`} name="total" type="number" required min="0" step="0.01" inputMode="decimal" placeholder={hint}
                          value={line.price} onChange={(e) => setLine(line.key, { price: e.target.value })} className={`${input} pl-7 text-right tabular-nums`} />
                      </div>
                    </div>
                    <div>
                      <label htmlFor={`${at}-price-is`} className={label}>Price is for</label>
                      <select id={`${at}-price-is`} name="priceIs" value={line.priceIs}
                        onChange={(e) => setLine(line.key, { priceIs: e.target.value as Line["priceIs"] })} className={input}>
                        <option value="total">All of them</option>
                        <option value="each">Each one</option>
                      </select>
                    </div>
                  </div>
                  {/* xl:mt-6.5 sets it level with the fields: the label line is 1.25rem plus its 0.375rem gap. */}
                  <button type="button" onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))} disabled={lines.length === 1}
                    aria-label={`Remove item ${n + 1}`} title="Remove this item"
                    className={`${removeButton} xl:col-start-6 xl:row-start-1 xl:mt-6.5`}>
                    <Xmark width={20} height={20} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <p className={`${wide} text-sm text-slate`} aria-live="polite">
                    {total === null ? "Enter the quantity and price."
                      : line.priceIs === "each" ? <>Line total <span className="tabular-nums text-ink">{formatPeso(total)}</span></>
                      : <>Unit price <span className="tabular-nums text-ink">{formatPeso(unitPrice(total, line.quantity))}</span></>}
                    {last ? <> · Last time {formatPeso(last)} each</> : null}
                  </p>
                  {item ? <input type="hidden" name="category" value="" /> : null}
                  {similar.length ? (
                    <div className={`${wide} text-sm text-ink`} aria-live="polite">
                      <p className="font-medium">Similar items already saved</p>
                      <ul className="mt-1 list-disc pl-5 text-slate">{similar.slice(0, 8).map((s) => <li key={s}>{s}</li>)}</ul>
                      <p className="mt-1 text-xs text-slate">Use one of these if it&apos;s the same item.</p>
                    </div>
                  ) : null}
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

        <section aria-labelledby={`${id}-delivery-h`} className={section}>
          <SectionHead id={`${id}-delivery-h`} title="Delivery Details" sub="Supplier source, arrival date, courier method and receiving staff" />
          <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
            <div>
              <label htmlFor={`${id}-supplier`} className={label}>Supplier</label>
              <ComboField id={`${id}-supplier`} name="supplier" value={supplier} onChange={setSupplier} options={supplierOptions}
                icon={<Shop width={16} height={16} strokeWidth={1.5} />}
                required maxLength={120} placeholder="Search or type a new supplier" newNote="New supplier" />
              {askDetails ? (
                <div className="mt-3 grid gap-3">
                  <SupplierDetail id={`${id}-address`} name="supplierAddress" title="Address" icon={MapPin} required maxLength={200}
                    placeholder="As printed on the receipt" error={result.fields?.supplierAddress} />
                  <SupplierDetail id={`${id}-phone`} name="supplierPhone" title="Phone number" icon={Phone} maxLength={40}
                    type="tel" error={result.fields?.supplierPhone} />
                  <SupplierDetail id={`${id}-contact`} name="supplierContact" title="Contact person" icon={User} maxLength={120}
                    error={result.fields?.supplierContact} />
                </div>
              ) : null}
            </div>
            <DateField id={`${id}-date`} title="Date received" today={today} />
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
                  <input name="deliveredByName" required maxLength={120} autoComplete="off" aria-label="Outside delivery"
                    value={deliveredName} onChange={(e) => setDeliveredName(e.target.value)}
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
                <input id={`${id}-number`} name="proofNumber" required maxLength={60} autoComplete="off" placeholder="As printed on the receipt" className={`${input} pl-9`} />
              </div>
            </div>
            <div className="sm:col-span-2">
              <UploadBox id={`${id}-photo`} title="Photo or PDF" inputRef={photo} required what="the receipt" />
            </div>
          </div>
        </section>

        <div className="grid gap-3 pt-5">
          {/* A supplier detail's error shows here when its field is hidden, as when the supplier list is out of date. */}
          {formError ? <p role="alert" className="rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">{formError}</p> : null}
          {result.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
          <div className="flex justify-end">
            <button type="submit" className={btnPrimary}>{pending ? "Saving…" : "Save"}</button>
          </div>
        </div>
      </fieldset>
    </form>
  );
}

function SupplierDetail({ id, name, title, icon: Icon, required, error, ...rest }: {
  id: string; name: string; title: string; icon: typeof User; required?: boolean; error?: string; maxLength: number; placeholder?: string; type?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className={label}>{title}{required ? null : <span className="font-normal text-slate"> (optional)</span>}</label>
      <div className="relative">
        <Icon width={16} height={16} strokeWidth={1.5} aria-hidden="true" className="pointer-events-none absolute top-4 left-3 text-slate" />
        <input id={id} name={name} required={required} autoComplete="off" aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined} className={`${input} pl-9`} {...rest} />
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}
