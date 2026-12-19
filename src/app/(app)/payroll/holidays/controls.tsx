"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { Add } from "@material-symbols-svg/react/w300";
import { DatePicker } from "@/components/date-picker";
import { Dialog } from "@/components/dialog";
import { btnPrimary, btnRow, btnSecondary, input } from "@/components/ui";
import { toDate } from "@/lib/cutoffs";
import type { FormResult } from "@/lib/forms";
import { HOLIDAY_KIND_LABEL } from "@/lib/labels";
import { addHoliday, archiveHoliday } from "../actions";

const label = "mb-1.5 block text-sm font-medium text-ink";

// Add holiday: a dialog with the date picker, like Create new cutoff. The
// calendar names the holidays already on a day and marks rest days.
export function AddHoliday(props: { defaultDate: string; today: string; holidays: { date: string; name: string }[]; restDays: number[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(addHoliday, {});
  const id = useId();
  const typed = result.values ?? {};

  // Close once a holiday is added; its message stays beside the button.
  useEffect(() => {
    if (result.ok) dialog.current?.close();
  }, [result]);

  const dayInfo = (iso: string) => ({
    note: props.holidays.find((h) => h.date === iso)?.name ?? (props.restDays.includes(toDate(iso).getUTCDay()) ? "Rest day" : undefined),
  });

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={() => dialog.current?.showModal()} className={btnPrimary}>
        <Add width={16} height={16} aria-hidden="true" />
        Add holiday
      </button>
      {result.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
      <Dialog ref={dialog} title="Add holiday" sub="From the year's proclamation.">
        <form key={result.at ?? "initial"} action={action} className="mt-5">
          <div className="grid items-start gap-4 sm:grid-cols-[200px_1fr]">
            <div>
              <label htmlFor={`${id}-date`} className={label}>Date</label>
              <DatePicker id={`${id}-date`} name="date" today={props.today} defaultValue={typed.date ?? props.defaultDate} openTo={typed.date ?? props.defaultDate} dayInfo={dayInfo} />
            </div>
            <div>
              <label htmlFor={`${id}-name`} className={label}>Name</label>
              <input id={`${id}-name`} name="name" required autoComplete="off" placeholder="Eid’l Fitr" defaultValue={typed.name} className={input} />
            </div>
          </div>
          <fieldset className="mt-4">
            <legend className={label}>Kind</legend>
            <div className="flex flex-col gap-2 sm:flex-row sm:gap-5">
              {Object.entries(HOLIDAY_KIND_LABEL).map(([kind, name]) => (
                <label key={kind} className="flex items-center gap-2 text-sm text-ink">
                  <input type="radio" name="kind" value={kind} defaultChecked={(typed.kind ?? "regular") === kind} className="size-4 accent-navy-800" />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
          {result.error ? <p role="alert" className="mt-4 text-sm text-danger">{result.error}</p> : null}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Adding…" : "Add holiday"}</button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export function RemoveHolidayButton({ id, name }: { id: string; name: string }) {
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();
  function remove() {
    confirm({
      title: `Remove ${name}?`,
      body: "It won't count as a holiday in any cutoff.",
      confirmLabel: "Remove holiday",
      risky: true,
      pendingLabel: "Removing…",
      run: async () => setError((await archiveHoliday(id)).error ?? null),
    });
  }
  return (
    <span className="flex flex-col items-end">
      <button type="button" onClick={remove} className={btnRow} aria-label={`Remove ${name}`}>Remove</button>
      {dialog}
      {error ? <span role="alert" className="mt-1 text-xs text-danger">{error}</span> : null}
    </span>
  );
}
