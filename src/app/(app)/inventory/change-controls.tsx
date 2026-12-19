"use client";

import { useId, useRef } from "react";
import { Block } from "@material-symbols-svg/react/w300";
import { useConfirm } from "@/components/confirm-dialog";
import { Dialog } from "@/components/dialog";
import { Status } from "@/components/status";
import { btnOutline, input, nameLink, rowIcon } from "@/components/ui";
import { formatStamp } from "@/lib/dates";
import { changeLines } from "@/lib/inventory";
import { cancelMovement } from "./actions";
import type { Change } from "./data";

// INV-8, INV-9: every change of a movement, one block per save: who and when, then field, old and new.
// withItem names a line's item, for a receipt with several lines; the stock card shows one item only.
export function ChangeList({ changes, withItem }: { changes: Change[]; withItem?: boolean }) {
  const saves = [...Map.groupBy(changes, (c) => `${c.changedAt}|${c.changedBy}`).values()];
  const value = (v: string, file?: boolean) =>
    file && v !== "—" ? <a href={`/inventory/files/${v}`} target="_blank" rel="noopener" className={nameLink}>View photo</a> : v;
  return (
    <div className="space-y-4">
      {saves.map((save) => (
        <table key={`${save[0].changedAt}${save[0].changedBy}`} className="w-full text-sm">
          <caption className="pb-1 text-left text-xs text-slate">
            Changed by {save[0].changedBy ?? "someone no longer here"} · {formatStamp(save[0].changedAt)}
          </caption>
          <thead>
            <tr className="border-b border-hairline text-left text-xs text-slate">
              <th scope="col" className="w-1/4 py-2 font-medium">Field</th>
              <th scope="col" className="py-2 font-medium">Old</th>
              <th scope="col" className="py-2 font-medium">New</th>
            </tr>
          </thead>
          <tbody>
            {save.flatMap((c) => changeLines(c).map((l) => ({ ...l, item: withItem ? c.item : null }))).map((l, i) => (
              <tr key={i} className="border-b border-rule">
                <th scope="row" className="py-2 text-left font-medium">{l.field}{l.item ? <span className="font-normal text-slate"> · {l.item}</span> : null}</th>
                <td className="py-2 text-slate tabular-nums">{value(l.old, l.file)}</td>
                <td className="py-2 tabular-nums">{value(l.new, l.file)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

// INV-8: a changed stock card row's mark. It opens what changed.
export function ChangedMark({ changes, what }: { changes: Change[]; what: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="ml-2 rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-link">
        <Status tone="navy">Changed</Status><span className="sr-only">: see what changed on {what}</span>
      </button>
      <Dialog ref={dialog} title="What changed" sub={what[0].toUpperCase() + what.slice(1)}>
        <div className="mt-4"><ChangeList changes={changes} /></div>
      </Dialog>
    </>
  );
}

// INV-7, INV-9: Cancel on a stock card row, or a labelled button on a receipt's View, asks for the reason.
// A refusal stays in the dialog. A cancel can't be undone.
export function CancelMovementButton({ id, kind, what, labelled = false }: { id: string; kind: string; what: string; labelled?: boolean }) {
  const [dialog, confirm] = useConfirm();
  const reason = useRef<HTMLTextAreaElement>(null);
  const field = useId();
  const ask = () => confirm({
    title: `Cancel ${what}?`,
    body: (
      <>
        <p>It stays listed, struck through, and counts for nothing. A cancel can&apos;t be undone.</p>
        <label htmlFor={field} className="mt-4 mb-1.5 block font-medium">Reason</label>
        <textarea id={field} ref={reason} required maxLength={200} rows={2} className={input} />
      </>
    ),
    confirmLabel: `Cancel ${kind.toLowerCase()}`,
    keepLabel: "Keep it",
    pendingLabel: "Cancelling…",
    risky: true,
    validate: () => reason.current?.reportValidity() ?? false,
    run: async () => (await cancelMovement(id, reason.current?.value ?? "")).error,
  });
  return (
    <>
      {labelled ? (
        <button type="button" onClick={ask} className={`${btnOutline} gap-1.5`}>
          <Block width={15} height={15} aria-hidden="true" />Cancel
        </button>
      ) : (
        <button type="button" onClick={ask} title="Cancel" className={rowIcon} aria-label={`Cancel ${what}`}>
          <Block width={16} height={16} aria-hidden="true" />
        </button>
      )}
      {dialog}
    </>
  );
}
