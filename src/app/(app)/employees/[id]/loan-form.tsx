"use client";

import { useActionState, useId, useState } from "react";
import { ChoiceField } from "@/components/choice-select";
import { useConfirm } from "@/components/confirm-dialog";
import { btnOutline, btnPrimary, btnRow, input } from "@/components/ui";
import { Add } from "@material-symbols-svg/react/w300";
import type { FormResult } from "@/lib/forms";
import { GOVERNMENT_LOAN_KINDS, type GovernmentLoanKind } from "@/lib/government-loans";
import { addGovernmentLoan, setGovernmentLoanArchived } from "../loan-actions";

const label = "mb-1.5 block text-sm font-medium text-ink";
const KIND_CHOICES = Object.entries(GOVERNMENT_LOAN_KINDS).map(([value, k]) => ({ value, label: k.label }));

// Adds a government loan from the agency's billing (PAY-4).
// The heading with Add government loan, the list (children), then the form once opened.
export function AddGovernmentLoanForm({ employeeId, children }: { employeeId: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, formData) => {
    const next = await addGovernmentLoan(employeeId, prev, formData);
    if (next.ok) setOpen(false);
    return next;
  }, {});
  const typed = result.values ?? {};
  const id = useId();
  // The application number is for Pag-IBIG loans only (PAY-4).
  const [kind, setKind] = useState(typed.kind ?? "");
  const pagibig = GOVERNMENT_LOAN_KINDS[kind as GovernmentLoanKind]?.agency === "pagibig";

  return (
    <>
      <div className="flex min-h-8 items-center gap-2">
        <h2 id="loans-title" className="flex-1 text-base font-bold text-ink">Government loans</h2>
        {open ? null : <button type="button" onClick={() => { setKind(""); setOpen(true); }} className={btnOutline}><Add width={16} height={16} aria-hidden="true" />Add loan</button>}
      </div>
      {children}
      {open ? (
        <form key={result.at ?? "initial"} action={action} className="mt-4">
          <p className="mb-3 text-xs text-slate">From the agency&apos;s billing. To change the amount, archive the loan and add a new one from that month.</p>
          <div className="grid gap-3">
            <div>
              <label htmlFor={`${id}-kind`} className={label}>Kind</label>
              <ChoiceField id={`${id}-kind`} name="kind" label="Kind" defaultValue={typed.kind ?? ""} onChange={setKind} placeholder="Choose a kind" choices={KIND_CHOICES} className="h-12! text-sm!" />
            </div>
            {pagibig ? (
              <div>
                <label htmlFor={`${id}-application`} className={label}>Application number <span className="font-normal text-slate">(optional)</span></label>
                <input id={`${id}-application`} name="applicationNo" maxLength={20} autoComplete="off" defaultValue={typed.applicationNo} aria-describedby={`${id}-application-hint`} className={input} />
                <p id={`${id}-application-hint`} className="mt-1 text-xs text-slate">From Pag-IBIG&apos;s loan approval. It prints on the STLRF.</p>
              </div>
            ) : null}
            <div>
              <label htmlFor={`${id}-amount`} className={label}>Monthly amount</label>
              <input id={`${id}-amount`} name="monthlyAmount" inputMode="decimal" autoComplete="off" placeholder="1200.00" defaultValue={typed.monthlyAmount} className={input} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`${id}-first`} className={label}>First month</label>
                <input id={`${id}-first`} name="firstMonth" type="month" required defaultValue={typed.firstMonth} className={input} />
              </div>
              <div>
                <label htmlFor={`${id}-last`} className={label}>Last month</label>
                <input id={`${id}-last`} name="lastMonth" type="month" required defaultValue={typed.lastMonth} className={input} />
              </div>
            </div>
          </div>
          {result.error ? <p role="alert" className="mt-3 text-sm text-danger">{result.error}</p> : null}
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={btnOutline}>Cancel</button>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Adding…" : "Add loan"}</button>
          </div>
        </form>
      ) : result.ok ? (
        <p role="status" className="mt-3 text-sm text-slate">{result.ok}</p>
      ) : null}
    </>
  );
}

export function GovernmentLoanArchiveButton({ employeeId, id, label: what, archived }: { employeeId: string; id: string; label: string; archived: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  function run() {
    confirm({
      title: archived ? `Restore the ${what}?` : `Archive the ${what}?`,
      body: archived ? "It counts again in its months." : "Use this for a wrong entry, a loan paid off early or a changed amount.",
      confirmLabel: archived ? "Restore loan" : "Archive loan",
      risky: !archived,
      pendingLabel: archived ? "Restoring…" : "Archiving…",
      run: async () => setError((await setGovernmentLoanArchived(employeeId, id, !archived)).error ?? null),
    });
  }

  return (
    <span className="flex flex-col items-end">
      <button type="button" onClick={run} className={btnRow} aria-label={`${archived ? "Restore" : "Archive"} the ${what}`}>
        {archived ? "Restore" : "Archive"}
      </button>
      {dialog}
      {error ? <span role="alert" className="mt-1 max-w-48 text-right text-xs text-danger">{error}</span> : null}
    </span>
  );
}
