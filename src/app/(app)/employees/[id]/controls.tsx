"use client";

import { useActionState, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ChoiceField, type Choice } from "@/components/choice-select";
import { useConfirm } from "@/components/confirm-dialog";
import { DatePicker } from "@/components/date-picker";
import { btnOutline, btnPrimary, btnRowDanger, btnSecondary, card, input } from "@/components/ui";
import { Add, Archive, Print, SwapHoriz, Undo } from "@material-symbols-svg/react/w300";
import { formatDate } from "@/lib/dates";
import type { FormResult } from "@/lib/forms";
import { addEmployeeRate, archiveRate, releaseCertificate, removePayBasis, setEmployeeArchived, switchPayBasis } from "../actions";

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
          <button type="button" onClick={() => setOpen(true)} className={btnOutline}><Add width={16} height={16} aria-hidden="true" />Add rate</button>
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

// PAY-28: the Pay basis heading with the switch button, the basis (children),
// then the form once opened. Pressing Switch asks to confirm first.
export function SwitchPayBasisForm({ employeeId, firstName, to, choices, children }: {
  employeeId: string;
  firstName: string;
  to: "fixed" | "daily";
  choices: Choice[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();
  const id = useId();
  const label = to === "fixed" ? "Switch to fixed pay" : "Switch to daily pay";

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const start = formatDate(String(formData.get("startDate")));
    confirm({
      title: to === "fixed" ? `Put ${firstName} on fixed pay from ${start}?` : `Put ${firstName} back on daily pay from ${start}?`,
      body: (
        <p>
          {to === "fixed"
            ? "Fixed pay is for managerial staff and field personnel only. They get no overtime, premium, night differential or service incentive leave."
            : "From then on they're paid for the days they work."}
        </p>
      ),
      confirmLabel: label,
      pendingLabel: "Switching…",
      run: async () => {
        const result = await switchPayBasis(employeeId, {}, formData);
        if (result.error) return result.error;
        setOpen(false);
        setDone(result.ok ?? null);
      },
    });
  }

  return (
    <>
      <div className="flex min-h-8 items-center gap-2">
        <h2 id="pay-basis-title" className="flex-1 text-base font-bold text-ink">Pay basis</h2>
        {open ? null : (
          <button type="button" onClick={() => { setOpen(true); setDone(null); }} className={btnOutline}><SwapHoriz width={16} height={16} aria-hidden="true" />{label}</button>
        )}
      </div>
      {children}
      {open ? (
        <form onSubmit={submit} className="mt-4 rounded-md bg-mist p-4">
          {choices.length ? (
            <>
              <label htmlFor={`${id}-start`} className="mb-1.5 block text-sm font-medium text-ink">Starts on the cutoff</label>
              <ChoiceField id={`${id}-start`} name="startDate" label="Starts on the cutoff" choices={choices} defaultValue={choices[0].value} />
              <input type="hidden" name="basis" value={to} />
              <p className="mt-2 text-xs text-slate">Only an open cutoff, or one after the last cutoff. Past cutoffs keep how they were paid.</p>
            </>
          ) : (
            <p className="text-sm text-ink">There&apos;s no open cutoff to start on. Add a cutoff first.</p>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={btnOutline}>Cancel</button>
            {choices.length ? <button type="submit" className={btnPrimary}>{label}</button> : null}
          </div>
        </form>
      ) : done ? (
        <p role="status" className="mt-3 text-sm text-slate">{done}</p>
      ) : null}
      {dialog}
    </>
  );
}

// An unused switch is removed (archived); the database keeps a used one.
export function RemovePayBasisButton({ employeeId, id, label }: { employeeId: string; id: string; label: string }) {
  const [dialog, confirm] = useConfirm();
  const remove = () =>
    confirm({
      title: `Remove the switch to ${label}?`,
      body: <p>Use this for a mistake. They&apos;re paid as before it.</p>,
      confirmLabel: "Remove switch",
      risky: true,
      pendingLabel: "Removing…",
      run: async () => (await removePayBasis(employeeId, id)).error,
    });
  return (
    <>
      <button type="button" onClick={remove} className={btnSecondary} aria-label={`Remove the switch to ${label}`}>Remove</button>
      {dialog}
    </>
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
        {archived ? <Undo width={16} height={16} aria-hidden="true" /> : <Archive width={16} height={16} aria-hidden="true" />}
        {archived ? "Restore employee" : "Archive employee"}
      </button>
      {dialog}
    </section>
  );
}

// REC-8: opens the certificate in a new tab; the route's POST saves the print. Back on this
// tab, the list refreshes to show it.
export function PrintCertificateForm({ employeeId, canShowPay }: { employeeId: string; canShowPay: boolean }) {
  const router = useRouter();
  const id = useId();
  return (
    <form
      action={`/employees/${employeeId}/certificate`}
      method="post"
      target="_blank"
      onSubmit={() => window.addEventListener("focus", () => router.refresh(), { once: true })}
      className="mt-3 flex flex-wrap items-center gap-4"
    >
      <button type="submit" className={btnOutline}><Print width={16} height={16} aria-hidden="true" />Print</button>
      {canShowPay ? (
        <label htmlFor={`${id}-pay`} className="flex items-center gap-2 text-sm text-ink">
          <input id={`${id}-pay`} type="checkbox" name="pay" value="1" className="size-4 accent-navy-800" />
          Include monthly pay
        </label>
      ) : null}
    </form>
  );
}

export function ReleaseCertificateButton({ id, number }: { id: string; number: string }) {
  const [dialog, confirm] = useConfirm();
  const release = () =>
    confirm({
      title: `Mark certificate no. ${number} as released?`,
      body: "This saves that you handed it to the employee, and when. It can't be undone.",
      confirmLabel: "Mark as released",
      pendingLabel: "Saving…",
      // A refusal shows in the dialog.
      run: async () => (await releaseCertificate(id)).error,
    });
  return (
    <>
      {/* -mx-2.5 cancels the padding, so the label lines up with the print's text. */}
      <button type="button" onClick={release} className={`${btnSecondary} -mx-2.5`}>Mark as released</button>
      {dialog}
    </>
  );
}
