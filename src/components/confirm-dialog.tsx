"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Dialog } from "./dialog";
import { btnDanger, btnPrimary, btnSecondary } from "./ui";

type Ask = {
  title: string;
  body?: React.ReactNode;
  /** Names the action: "Lock October 16–31", "Archive account". */
  confirmLabel: string;
  /** Shown while it runs: "Locking…". */
  pendingLabel: string;
  /** In place of "Cancel" when the action is itself a cancel: "Keep it". */
  keepLabel?: string;
  disabled?: boolean;
  /** Archive, delete, remove: the action shows as a red outline. */
  risky?: boolean;
  validate?: () => boolean;
  /** The action. The dialog stays open, its buttons disabled, until it finishes. A returned string is a refusal: it shows in the dialog, which stays open. */
  run: () => Promise<unknown>;
};

// In place of the browser's confirm box: `confirm({...})` opens a Dialog with
// Cancel and the action. Render `dialog` once in the component.
export function useConfirm() {
  const ref = useRef<HTMLDialogElement>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [pending, startTransition] = useTransition();
  const [refusal, setRefusal] = useState<string | null>(null);

  useEffect(() => {
    if (ask) ref.current?.showModal();
  }, [ask]);
  // Forget the question once the dialog closes (Cancel, Escape or done): Next
  // replays effects when it shows a page kept from before, and a remembered
  // question would open the dialog again.
  useEffect(() => {
    const d = ref.current;
    const forget = () => setAsk(null);
    d?.addEventListener("close", forget);
    return () => d?.removeEventListener("close", forget);
  }, []);

  const dialog = (
    <Dialog ref={ref} title={ask?.title ?? ""} narrow>
      {ask?.body ? <div className="mt-3 text-sm text-ink">{ask.body}</div> : null}
      {refusal ? <p role="alert" className="mt-3 text-sm text-danger">{refusal}</p> : null}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" disabled={pending} onClick={() => ref.current?.close()} className={btnSecondary}>{ask?.keepLabel ?? "Cancel"}</button>
        <button
          type="button"
          disabled={pending || ask?.disabled}
          onClick={() => {
            if (ask?.validate && !ask.validate()) return;
            startTransition(async () => {
              const refused = await ask?.run();
              if (typeof refused === "string") setRefusal(refused);
              else ref.current?.close();
            });
          }}
          className={`${ask?.risky ? btnDanger : btnPrimary} ${ask?.disabled && !pending ? "disabled:cursor-not-allowed!" : ""}`}
        >
          {pending ? ask?.pendingLabel : ask?.confirmLabel}
        </button>
      </div>
    </Dialog>
  );

  // A new question starts without the last one's refusal.
  const open = (next: Ask) => { setRefusal(null); setAsk(next); };
  return [dialog, open] as const;
}
