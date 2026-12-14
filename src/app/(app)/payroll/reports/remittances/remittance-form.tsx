"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { DatePicker } from "@/components/date-picker";
import { Dialog } from "@/components/dialog";
import { btnOutline, btnPrimary, btnSecondary, input } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { recordRemittance } from "./actions";

const label = "mb-1.5 block text-sm font-medium text-ink";

// Record remittance, or Record filing on the BIR tab (PAY-21): a dialog on the
// agency's tab. It edits the month's record when there is one.
export function RecordRemittance(props: {
  agency: string;
  agencyLabel: string;
  month: string;
  period: string;
  today: string;
  saved?: { paidOn: string; referenceNo: string; note: string | null };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(
    recordRemittance.bind(null, { agency: props.agency, month: props.month }),
    {},
  );
  const id = useId();
  const typed = result.values ?? {};
  const bir = props.agency === "bir";
  const title = `${props.saved ? "Change" : "Record"} ${bir ? "filing" : "remittance"}`;

  useEffect(() => {
    if (result.ok) dialog.current?.close();
  }, [result]);

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={() => dialog.current?.showModal()} className={props.saved ? btnOutline : btnPrimary}>
        {title}
      </button>
      {result.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
      <Dialog ref={dialog} narrow title={title} sub={`${props.agencyLabel} · ${props.period}`}>
        <form key={result.at ?? "initial"} action={action} className="mt-5 flex flex-col gap-4">
          <div>
            <label htmlFor={`${id}-paid`} className={label}>{bir ? "Date filed" : "Date paid"}</label>
            <DatePicker id={`${id}-paid`} name="paidOn" today={props.today} defaultValue={typed.paidOn ?? props.saved?.paidOn} openTo={props.today} />
          </div>
          <div>
            <label htmlFor={`${id}-ref`} className={label}>Reference number</label>
            <input id={`${id}-ref`} name="referenceNo" required maxLength={40} autoComplete="off" defaultValue={typed.referenceNo ?? props.saved?.referenceNo} className={input} />
            <p className="mt-1 text-xs text-slate">{bir ? "The filing reference number from eFPS or eBIRForms." : "The SSS PRN, or the PhilHealth or Pag-IBIG receipt number."}</p>
          </div>
          <div>
            <label htmlFor={`${id}-note`} className={label}>Note <span className="font-normal text-slate">(optional)</span></label>
            <textarea id={`${id}-note`} name="note" rows={2} maxLength={300} defaultValue={typed.note ?? props.saved?.note ?? ""} className={`${input} h-auto py-2`} />
          </div>
          {result.error ? <p role="alert" className="text-sm text-danger">{result.error}</p> : null}
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save"}</button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
