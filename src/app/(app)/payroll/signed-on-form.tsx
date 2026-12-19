"use client";

import { useActionState, useCallback, useEffect, useId, useRef, useState } from "react";
import { Archive, CheckCircle, EventAvailable, Print } from "@material-symbols-svg/react/w300";
import { DatePicker } from "@/components/date-picker";
import { Dialog } from "@/components/dialog";
import { Menu } from "@/components/menu";
import { Status } from "@/components/status";
import { btnPrimary, btnRow, btnSecondary, menuItem, menuItemDanger } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { formatDate, todayInManila } from "@/lib/dates";
import { saveSignedOn } from "./run-actions";

// PAY-6, PAY-20: whether the signed consent form came back. It never warns or
// blocks, so Not signed is a grey dot.
export function ConsentStatus({ signedOn }: { signedOn: string | null }) {
  return signedOn
    ? <Status tone="green" icon={CheckCircle}>Consent signed {formatDate(signedOn)}</Status>
    : <Status tone="grey">Consent not signed</Status>;
}

// A row with a consent form keeps its other actions in a Menu, so the row shows
// at most one button: Print, Enter signed date, then Remove apart by a rule.
// `name` says which row it is, for screen readers. Text only: it repeats on every row.
export function RowMenu({ name, consent, remove }: {
  name: string;
  consent?: { href: string; sign?: (back: HTMLElement | null) => void };
  remove?: () => void;
}) {
  return (
    <Menu label="Menu" name={`Menu: ${name}`} buttonClass={btnRow}>
      {consent ? (
        <a href={consent.href} target="_blank" rel="noopener" className={menuItem}>
          <Print width={16} height={16} aria-hidden="true" className="text-slate" />
          Print consent form
        </a>
      ) : null}
      {consent?.sign ? (
        <button
          type="button"
          // The item closes with the Menu, so focus goes back to the Menu's button.
          onClick={(e) => consent.sign?.(document.querySelector<HTMLElement>(`[aria-controls="${e.currentTarget.parentElement?.id}"]`))}
          className={menuItem}
        >
          <EventAvailable width={16} height={16} aria-hidden="true" className="text-slate" />
          Enter signed date
        </button>
      ) : null}
      {remove ? (
        <>
          {consent ? <hr className="my-1 border-rule" /> : null}
          <button type="button" onClick={remove} className={menuItemDanger}>
            <Archive width={16} height={16} aria-hidden="true" />
            Remove
          </button>
        </>
      ) : null}
    </Menu>
  );
}

type Target = { kind: "bale" | "adjustment"; id: string };

// Payroll Edit enters the signed date once, in a dialog opened from the row's Menu.
// Returns the dialog to render and a function that opens it for one row.
export function useSignedOn() {
  const ref = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const [target, setTarget] = useState<(Target & { n: number }) | null>(null);
  const close = useCallback(() => ref.current?.close(), []);
  // However it closes (Save, Cancel, Escape), focus returns to the row's Menu.
  useEffect(() => {
    const d = ref.current;
    const restore = () => back.current?.focus();
    d?.addEventListener("close", restore);
    return () => d?.removeEventListener("close", restore);
  }, []);
  const dialog = (
    <Dialog ref={ref} title="Consent form signed" sub="Enter the day the employee signed it. It can't be changed later." narrow>
      {target ? <SignedOnForm key={target.n} target={{ kind: target.kind, id: target.id }} close={close} /> : null}
    </Dialog>
  );
  const open = (t: Target, from: HTMLElement | null) => {
    back.current = from;
    setTarget({ ...t, n: Date.now() });
    ref.current?.showModal();
  };
  return [dialog, open] as const;
}

function SignedOnForm({ target, close }: { target: Target; close: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(saveSignedOn.bind(null, target), {});
  const id = useId();
  const today = todayInManila();
  useEffect(() => {
    if (result.ok) close();
  }, [result, close]);
  return (
    <form action={action} className="mt-4">
      <label htmlFor={`${id}-on`} className="mb-1.5 block text-sm font-medium text-ink">Signed on</label>
      <DatePicker
        id={`${id}-on`}
        name="signedOn"
        today={today}
        defaultValue={result.values?.signedOn}
        dayInfo={(iso) => (iso > today ? { off: true, note: "After today" } : {})}
        invalid={Boolean(result.error)}
        describedBy={result.error ? `${id}-error` : undefined}
      />
      {result.error ? <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-danger">{result.error}</p> : null}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" disabled={pending} onClick={close} className={btnSecondary}>Cancel</button>
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}
