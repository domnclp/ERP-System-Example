"use client";

import Decimal from "decimal.js";
import { useActionState, useId, useState } from "react";
import { ChoiceField } from "@/components/choice-select";
import { useConfirm } from "@/components/confirm-dialog";
import { DatePicker } from "@/components/date-picker";
import { btnOutline, btnPrimary, btnRow, input } from "@/components/ui";
import { Add } from "@material-symbols-svg/react/w300";
import type { FormResult } from "@/lib/forms";
import { formatPeso, peso } from "@/lib/money";
import { addConfidentialExtension, addDelivery, addMaternityLeave, addMaternityPay, archiveMaternityLeave, setConfidentialExtensionArchived, setDeliveryArchived } from "../personal-actions";

const label = "mb-1.5 block text-sm font-medium text-ink";
const optional = <span className="font-normal text-slate"> (optional)</span>;
// A dropdown at the height and text size of the inputs beside it (design/components.md › Choice lists).
const FIELD_HEIGHT = "h-12! text-sm!";

// Adds a delivery: its date and a note of what was received (REC-7).
// The Deliveries heading with Add delivery, the list (children), then the form once opened.
export function AddDeliveryForm({ employeeId, today, children }: { employeeId: string; today: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, formData) => {
    const next = await addDelivery(employeeId, prev, formData);
    if (next.ok) setOpen(false);
    return next;
  }, {});
  const typed = result.values ?? {};
  const id = useId();

  return (
    <>
      <div className="flex min-h-8 items-center gap-2">
        <h2 id="deliveries-title" className="flex-1 text-base font-bold text-ink">Deliveries</h2>
        {open ? null : <button type="button" onClick={() => setOpen(true)} className={btnOutline}><Add width={16} height={16} aria-hidden="true" />Add delivery</button>}
      </div>
      {children}
      {open ? (
    <form key={result.at ?? "initial"} action={action} className="mt-4">
      <div className="grid gap-3">
        <div>
          <label htmlFor={`${id}-on`} className={label}>Date</label>
          <DatePicker id={`${id}-on`} name="deliveredOn" today={today} defaultValue={typed.deliveredOn} />
        </div>
        <div>
          <label htmlFor={`${id}-note`} className={label}>Note{optional}</label>
          <input id={`${id}-note`} name="note" maxLength={200} defaultValue={typed.note} aria-describedby={`${id}-note-hint`} className={input} />
          <p id={`${id}-note-hint`} className="mt-1 text-xs text-slate">Write what was received, like &ldquo;Birth certificate received&rdquo;. No medical details.</p>
        </div>
      </div>
      {result.error ? <p role="alert" className="mt-3 text-sm text-danger">{result.error}</p> : null}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className={btnOutline}>Cancel</button>
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Adding…" : "Add delivery"}</button>
      </div>
    </form>
      ) : result.ok ? (
        <p role="status" className="mt-3 text-sm text-slate">{result.ok}</p>
      ) : null}
    </>
  );
}

export function DeliveryArchiveButton({ employeeId, id, label: what, archived }: { employeeId: string; id: string; label: string; archived: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  function run() {
    confirm({
      title: archived ? `Restore the delivery on ${what}?` : `Archive the delivery on ${what}?`,
      body: archived ? "It counts again for paternity leave and the maternity leave allocation." : "Use this for a wrong entry. It stops counting for leave.",
      confirmLabel: archived ? "Restore delivery" : "Archive delivery",
      risky: !archived,
      pendingLabel: archived ? "Restoring…" : "Archiving…",
      run: async () => setError((await setDeliveryArchived(employeeId, id, !archived)).error ?? null),
    });
  }

  return (
    <span className="flex flex-col items-end">
      <button type="button" onClick={run} className={btnRow} aria-label={`${archived ? "Restore" : "Archive"} the delivery on ${what}`}>
        {archived ? "Restore" : "Archive"}
      </button>
      {dialog}
      {error ? <span role="alert" className="mt-1 max-w-48 text-right text-xs text-danger">{error}</span> : null}
    </span>
  );
}

type Extension = { id: string; extra_days: number; order_ref: string; archived_at: string | null };

// Extra Confidential leave days for this year, each from a protection order
// (PAY-27). The reference is the only note: nothing about why (RA 9262 Sec. 44).
export function ConfidentialExtensions({ employeeId, year, extensions, canEdit }: { employeeId: string; year: number; extensions: Extension[]; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, formData) => {
    const next = await addConfidentialExtension(employeeId, year, prev, formData);
    if (next.ok) setOpen(false);
    return next;
  }, {});
  const typed = result.values ?? {};
  const id = useId();
  const days = (n: number) => `${n} extra ${n === 1 ? "day" : "days"}`;

  return (
    <section aria-labelledby={`${id}-title`} className="py-5">
      <Heading id={`${id}-title`} title="Confidential leave" action={canEdit && !open ? <button type="button" onClick={() => setOpen(true)} className={btnOutline}><Add width={16} height={16} aria-hidden="true" />Add extra days</button> : null} />
      {extensions.length ? (
        <ul className="mt-1">
          {extensions.map((x) => (
            <li key={x.id} className="flex items-center gap-3 border-b border-rule py-2.5 last:border-0">
              <span className={`flex-1 text-sm ${x.archived_at ? "text-slate" : "text-ink"}`}>
                {days(x.extra_days)} · {x.order_ref}
                {x.archived_at ? " · Archived" : ""}
              </span>
              {canEdit ? <ExtensionArchiveButton employeeId={employeeId} id={x.id} label={x.order_ref} archived={Boolean(x.archived_at)} /> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-slate">None. A protection order can give more than 10 days.</p>
      )}
      {canEdit && open ? (
        <form key={result.at ?? "initial"} action={action} className="mt-4">
          <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <div>
              <label htmlFor={`${id}-days`} className={label}>Extra days</label>
              <input id={`${id}-days`} name="extraDays" type="number" autoFocus inputMode="numeric" min={1} max={366} step={1} defaultValue={typed.extraDays} className={input} />
            </div>
            <div>
              <label htmlFor={`${id}-ref`} className={label}>Protection order reference</label>
              <input id={`${id}-ref`} name="orderRef" maxLength={80} defaultValue={typed.orderRef} aria-describedby={`${id}-ref-hint`} className={input} />
              <p id={`${id}-ref-hint`} className="mt-1 text-xs text-slate">Only the order&apos;s reference number. No case details.</p>
            </div>
          </div>
          {result.error ? <p role="alert" className="mt-3 text-sm text-danger">{result.error}</p> : null}
          <FormButtons onCancel={() => setOpen(false)} pending={pending} label="Add extra days" pendingLabel="Adding…" />
        </form>
      ) : result.ok ? (
        <p role="status" className="mt-3 text-sm text-slate">{result.ok}</p>
      ) : null}
    </section>
  );
}

// A section heading in the employee page's cards: the title and its action on the right.
function Heading({ id, title, action }: { id: string; title: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center gap-2">
      <h2 id={id} className="flex-1 text-base font-bold text-ink">{title}</h2>
      {action}
    </div>
  );
}

// Cancel and the submit button at a form's bottom right.
function FormButtons({ onCancel, pending, label, pendingLabel }: { onCancel: () => void; pending: boolean; label: string; pendingLabel: string }) {
  return (
    <div className="mt-3 flex justify-end gap-2">
      <button type="button" onClick={onCancel} className={btnOutline}>Cancel</button>
      <button type="submit" disabled={pending} className={btnPrimary}>{pending ? pendingLabel : label}</button>
    </div>
  );
}

function ExtensionArchiveButton({ employeeId, id, label: what, archived }: { employeeId: string; id: string; label: string; archived: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  function run() {
    confirm({
      title: archived ? `Restore the extra days from ${what}?` : `Archive the extra days from ${what}?`,
      body: archived ? "They count again for this year's Confidential leave." : "Use this for a wrong entry. The days stop counting. Days already taken stay.",
      confirmLabel: archived ? "Restore days" : "Archive days",
      risky: !archived,
      pendingLabel: archived ? "Restoring…" : "Archiving…",
      run: async () => setError((await setConfidentialExtensionArchived(employeeId, id, !archived)).error ?? null),
    });
  }

  return (
    <span className="flex flex-col items-end">
      <button type="button" onClick={run} className={btnRow} aria-label={`${archived ? "Restore" : "Archive"} the extra days from ${what}`}>
        {archived ? "Restore" : "Archive"}
      </button>
      {dialog}
      {error ? <span role="alert" className="mt-1 max-w-48 text-right text-xs text-danger">{error}</span> : null}
    </span>
  );
}

// Records a maternity leave period (PAY-27): its first day, its length and the
// date she filed with SSS. The database fills her attendance days.
// The Maternity leave heading with Record leave, the periods (children), then the form once opened.
export function AddMaternityLeaveForm({ employeeId, today, children }: { employeeId: string; today: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, formData) => {
    const next = await addMaternityLeave(employeeId, prev, formData);
    if (next.ok) setOpen(false);
    return next;
  }, {});
  const typed = result.values ?? {};
  const id = useId();

  return (
    <>
      <Heading id="maternity-title" title="Maternity leave" action={open ? null : <button type="button" onClick={() => setOpen(true)} className={btnOutline}><Add width={16} height={16} aria-hidden="true" />Record leave</button>} />
      {children}
      {open ? (
    <form key={result.at ?? "initial"} action={action} className="mt-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor={`${id}-starts`} className={label}>First day</label>
          <DatePicker id={`${id}-starts`} name="startsOn" today={today} defaultValue={typed.startsOn} />
        </div>
        <div>
          <label htmlFor={`${id}-days`} className={label}>Length</label>
          <ChoiceField
            id={`${id}-days`}
            name="days"
            label="Length"
            defaultValue={typed.days ?? "105"}
            choices={[
              { value: "105", label: "105 days" },
              { value: "120", label: "120 days", hint: "Solo parent" },
              { value: "60", label: "60 days", hint: "Miscarriage or emergency termination" },
            ]}
            className={FIELD_HEIGHT}
          />
        </div>
        <div>
          <label htmlFor={`${id}-filed`} className={label}>Filed with SSS on</label>
          <DatePicker id={`${id}-filed`} name="filedOn" today={today} defaultValue={typed.filedOn} />
        </div>
      </div>
      <p className="mt-2 text-xs text-slate">Every working day in the period becomes Maternity leave on her attendance, at ₱0 a day. Entries already on those days are replaced.</p>
      {result.error ? <p role="alert" className="mt-3 text-sm text-danger">{result.error}</p> : null}
      <FormButtons onCancel={() => setOpen(false)} pending={pending} label="Record maternity leave" pendingLabel="Recording…" />
    </form>
      ) : result.ok ? (
        <p role="status" className="mt-3 text-sm text-slate">{result.ok}</p>
      ) : null}
    </>
  );
}

export function MaternityArchiveButton({ employeeId, id, label: what }: { employeeId: string; id: string; label: string }) {
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  function run() {
    confirm({
      title: `Archive the maternity leave of ${what}?`,
      body: "Use this for a wrong entry. Her Maternity leave days are archived too, so those days are empty again. Record the right period after.",
      confirmLabel: "Archive maternity leave",
      risky: true,
      pendingLabel: "Archiving…",
      run: async () => setError((await archiveMaternityLeave(employeeId, id)).error ?? null),
    });
  }

  return (
    <span className="flex flex-col items-end">
      <button type="button" onClick={run} className={btnRow} aria-label={`Archive the maternity leave of ${what}`}>
        Archive
      </button>
      {dialog}
      {error ? <span role="alert" className="mt-1 max-w-48 text-right text-xs text-danger">{error}</span> : null}
    </span>
  );
}

// Her maternity pay (PAY-27): the approver enters the SSS benefit and picks an
// open cutoff, sees full pay and the salary differential, and confirms.
export function AddMaternityPayForm({ employeeId, periodId, period, fullPay, openCutoffs }: {
  employeeId: string;
  periodId: string;
  period: string;
  fullPay: string;
  openCutoffs: { id: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<FormResult>({});
  const [benefit, setBenefit] = useState("");
  const [dialog, confirm] = useConfirm();
  const id = useId();
  const valid = /^\d{1,7}(\.\d{1,2})?$/.test(benefit.trim()) && Number(benefit) > 0;
  const differential = valid ? Decimal.max(0, peso(fullPay).minus(peso(benefit.trim()))) : null;

  function run(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const cutoff = openCutoffs.find((c) => c.id === data.get("cutoffId"))?.label;
    if (!valid || !differential || !cutoff) return setResult({ error: !valid ? "Enter the SSS maternity benefit in pesos, like 63000." : "Choose the open cutoff to pay it on." });
    confirm({
      title: `Add her maternity pay to the ${cutoff} cutoff?`,
      body: (
        <>
          <p>Two adjustments, both untaxed: the maternity benefit advance of {formatPeso(benefit.trim())} and a salary differential of {formatPeso(differential)}.</p>
          <p className="mt-2">After this, the period {period} can&apos;t change or be archived.</p>
        </>
      ),
      confirmLabel: "Add maternity pay",
      pendingLabel: "Adding…",
      run: async () => setResult(await addMaternityPay(employeeId, periodId, {}, data)),
    });
  }

  if (!openCutoffs.length) return <p className="mt-1 text-xs text-slate">Full pay {formatPeso(fullPay)}. Create an open cutoff to add her maternity pay.</p>;
  if (!open) {
    return (
      <div className="mt-2">
        <button type="button" onClick={() => setOpen(true)} className={btnOutline}><Add width={16} height={16} aria-hidden="true" />Add maternity pay</button>
        {result.ok ? <p role="status" className="mt-2 text-sm text-slate">{result.ok}</p> : null}
      </div>
    );
  }
  return (
    <form onSubmit={run} className="mt-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-benefit`} className={label}>SSS maternity benefit</label>
          <input id={`${id}-benefit`} name="benefit" autoFocus inputMode="decimal" value={benefit} onChange={(e) => setBenefit(e.target.value)} className={input} />
        </div>
        <div>
          <label htmlFor={`${id}-cutoff`} className={label}>Pay on</label>
          <ChoiceField id={`${id}-cutoff`} name="cutoffId" label="Pay on" defaultValue={openCutoffs[0].id} choices={openCutoffs.map((c) => ({ value: c.id, label: c.label }))} className={FIELD_HEIGHT} />
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-1 text-sm">
        <dt className="text-slate">Full pay for the period</dt>
        <dd className="text-right tabular-nums text-ink">{formatPeso(fullPay)}</dd>
        <dt className="text-slate">Salary differential</dt>
        <dd className="text-right tabular-nums text-ink">{differential ? formatPeso(differential) : "—"}</dd>
      </dl>
      {result.error ? <p role="alert" className="mt-3 text-sm text-danger">{result.error}</p> : null}
      {result.ok ? <p role="status" className="mt-3 text-sm text-ink">{result.ok}</p> : null}
      <FormButtons onCancel={() => setOpen(false)} pending={false} label="Add maternity pay" pendingLabel="Adding…" />
      {dialog}
    </form>
  );
}
