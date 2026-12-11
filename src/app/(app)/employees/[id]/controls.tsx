"use client";

import { useActionState, useId, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { DatePicker } from "@/components/date-picker";
import { btnOutline, btnPrimary, btnRowDanger, btnSecondary, card, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { addEmployeeRate, archiveRate, setEmployeeArchived } from "../actions";

// The Daily rate heading with Add rate, the rate (children), then the form once opened.
export function AddRateForm({ employeeId, today, children }: { employeeId: string; today: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, formData) => {
    const next = await addEmployeeRate(employeeId, prev, formData);
    if (next.ok) setOpen(false);
    return next;
  }, {});
  const typed = result.values ?? {};
  const id = useId();

  return (
    <>
      <div className="flex min-h-8 items-center gap-2">
        <h2 id="rate-title" className="flex-1 text-base font-bold text-ink">Daily rate</h2>
        {open ? null : (
          <button type="button" onClick={() => setOpen(true)} className={btnOutline}>Add rate</button>
        )}
      </div>
      {children}
      {open ? (
        <form key={result.at ?? "initial"} action={action} className="mt-4 rounded-md bg-mist p-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${id}-amount`} className="mb-1.5 block text-sm font-medium text-ink">Daily rate (₱)</label>
              <input id={`${id}-amount`} name="dailyRate" required autoFocus inputMode="decimal" placeholder="650.00" defaultValue={typed.dailyRate} className={input} />
            </div>
            <div>
              <label htmlFor={`${id}-from`} className="mb-1.5 block text-sm font-medium text-ink">Starting on</label>
              <DatePicker id={`${id}-from`} name="effectiveDate" today={today} defaultValue={typed.effectiveDate ?? today} />
            </div>
          </div>
          <p className="mt-2 text-xs text-slate">Past cutoffs keep the rate that applied then.</p>
          {result.error ? <p role="alert" className="mt-3 text-sm text-danger">{result.error}</p> : null}
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={btnOutline}>Cancel</button>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Adding…" : "Add rate"}</button>
          </div>
        </form>
      ) : result.ok ? (
        <p role="status" className="mt-3 text-sm text-slate">{result.ok}</p>
      ) : null}
    </>
  );
}

export function ArchiveRateButton({ id, label }: { id: string; label: string }) {
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  function archive() {
    confirm({
      title: `Archive the rate ${label}?`,
      body: "Use this for a wrong entry. The rate before it applies again.",
      confirmLabel: "Archive rate",
      risky: true,
      pendingLabel: "Archiving…",
      run: async () => setError((await archiveRate(id)).error ?? null),
    });
  }

  return (
    <span className="flex flex-col items-end">
      <button type="button" onClick={archive} className={btnSecondary} aria-label={`Archive rate ${label}`}>Archive</button>
      {dialog}
      {error ? <span role="alert" className="mt-1 max-w-48 text-right text-xs text-danger">{error}</span> : null}
    </span>
  );
}

export function ArchiveEmployee({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  const [dialog, confirm] = useConfirm();

  function run() {
    confirm({
      title: archived ? `Restore ${name}?` : `Archive ${name}?`,
      body: archived
        ? "They return to the employee list."
        : "They leave the employee list and future payroll. Their records and pay history are kept.",
      confirmLabel: archived ? "Restore employee" : "Archive employee",
      risky: !archived,
      pendingLabel: archived ? "Restoring…" : "Archiving…",
      // A refusal stays in the dialog, next to the button that caused it.
      run: async () => (await setEmployeeArchived(id, !archived)).error,
    });
  }

  return (
    // One quiet row: what it does on the left, the action on the right (red only to archive).
    <section aria-labelledby="archive-title" className={`${card} flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3`}>
      <div className="min-w-0 flex-1">
        <h2 id="archive-title" className="text-sm font-semibold text-ink">
          {archived ? "Archived employee" : "Archive employee"}
        </h2>
        <p className="text-xs text-slate">
          {archived
            ? "Left out of lists and payroll. Restore to bring back all their records."
            : "For a record added by mistake. If the person left, set their status to Separated."}
        </p>
      </div>
      <button type="button" onClick={run} className={archived ? btnOutline : btnRowDanger}>
        {archived ? "Restore employee" : "Archive employee"}
      </button>
      {dialog}
    </section>
  );
}
