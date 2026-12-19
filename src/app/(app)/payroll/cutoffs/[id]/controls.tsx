"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { useRouter } from "next/navigation";
import { Archive, CalendarMonth, Undo } from "@material-symbols-svg/react/w300";
import { Dialog } from "@/components/dialog";
import { btnOutline, btnPrimary, btnRow, btnRowDanger, btnSecondary } from "@/components/ui";
import { type CutoffHalf, type Holiday, type OtherCutoff, HALF_LABEL } from "@/lib/cutoffs";
import { formatDateWithWeekday, formatLongPeriod, formatMonthYear } from "@/lib/dates";
import type { FormResult } from "@/lib/forms";
import { archiveCutoff, restoreCutoff, updateCutoffDates } from "../../actions";
import { CutoffDateFields } from "../../controls";

type CutoffDates = { id: string; periodStart: string; periodEnd: string; payDay: string; payMonth: string; half: CutoffHalf };

// A cutoff's dates on the Payroll Settings page, so you see what Change dates
// would change. The dates change only while the cutoff is Open (PAY-3); past
// Open it says why they're fixed.
export function CutoffDatesPanel(props: {
  cutoff: CutoffDates;
  status: "open" | "in_review" | "approved" | "locked";
  canChange: boolean;
  others: OtherCutoff[];
  restDays: number[];
  holidays: Holiday[];
  today: string;
}) {
  const dates = useRef<HTMLDialogElement>(null);
  const { cutoff, status } = props;
  const changeable = status === "open" && props.canChange;
  const rows = [
    ["Period", formatLongPeriod(cutoff.periodStart, cutoff.periodEnd)],
    ["Pay day", formatDateWithWeekday(cutoff.payDay)],
    ["Pay month", `${formatMonthYear(cutoff.payMonth)} · ${HALF_LABEL[cutoff.half]}`],
  ];

  return (
    <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
      <div className="min-w-0 flex-1">
        <dl className="flex flex-wrap gap-x-10 gap-y-3 text-sm">
          {rows.map(([term, value]) => (
            <div key={term}>
              <dt className="text-xs text-slate">{term}</dt>
              <dd className="mt-1 font-semibold text-ink tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {changeable ? null : (
          <p className="mt-3 text-sm text-slate">
            {status === "locked"
              ? "The dates are fixed: a locked cutoff never changes."
              : status === "open"
                ? "You need Payroll Edit to change this cutoff's dates."
                : "The dates are fixed: move the cutoff back to Open to change them."}
          </p>
        )}
      </div>
      {changeable ? (
        <>
          <button type="button" onClick={() => dates.current?.showModal()} className={btnOutline}>
            <CalendarMonth width={16} height={16} aria-hidden="true" />
            Change dates
          </button>
          <ChangeDatesDialog dialog={dates} cutoff={cutoff} others={props.others} restDays={props.restDays} holidays={props.holidays} today={props.today} />
        </>
      ) : null}
    </div>
  );
}

// Archive cutoff, for an Open cutoff added by mistake. It's archived, not
// deleted (ADR 0003), and Payroll opens on the current cutoff after.
export function RemoveCutoff({ cutoffId }: { cutoffId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  function remove() {
    confirm({
      title: "Archive this cutoff?",
      body: "Do this only if it was added by mistake. You can restore it from Payroll settings.",
      confirmLabel: "Archive cutoff",
      risky: true,
      pendingLabel: "Archiving…",
      run: async () => {
        const r = await archiveCutoff(cutoffId);
        if (r.error) setError(r.error);
        else router.push("/payroll");
      },
    });
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button type="button" onClick={remove} className={`${btnRowDanger} border border-danger`}>
        <Archive width={16} height={16} aria-hidden="true" />
        Archive cutoff
      </button>
      {error ? <p role="alert" className="max-w-64 text-right text-sm text-danger">{error}</p> : null}
      {dialog}
    </div>
  );
}

// Restore an archived cutoff, on the Payroll Settings page.
export function RestoreCutoffButton({ id, period }: { id: string; period: string }) {
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();

  function restore() {
    confirm({
      title: `Restore ${period}?`,
      body: "It returns to Payroll and Attendance as an Open cutoff.",
      confirmLabel: "Restore cutoff",
      pendingLabel: "Restoring…",
      run: async () => setError((await restoreCutoff(id)).error ?? null),
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={restore} className={btnRow}>
        <Undo width={16} height={16} aria-hidden="true" />
        Restore
      </button>
      {dialog}
      {error ? <p role="alert" className="max-w-64 text-right text-xs text-danger">{error}</p> : null}
    </div>
  );
}

// An Open cutoff's dates, with the same fields and rules as Create new cutoff
// (PAY-3). `others` leaves this cutoff out, so it doesn't overlap itself.
function ChangeDatesDialog(props: {
  dialog: React.RefObject<HTMLDialogElement | null>;
  cutoff: CutoffDates;
  others: OtherCutoff[];
  restDays: number[];
  holidays: Holiday[];
  today: string;
}) {
  const { dialog, cutoff } = props;
  const [result, action, pending] = useActionState<FormResult, FormData>(updateCutoffDates.bind(null, cutoff.id), {});
  const id = useId();
  const v = { periodStart: cutoff.periodStart, periodEnd: cutoff.periodEnd, payDay: cutoff.payDay, payMonth: cutoff.payMonth, half: cutoff.half, ...(result.values ?? {}) };

  // Saved: close the dialog; the page shows the new dates.
  useEffect(() => {
    if (result.ok) dialog.current?.close();
  }, [result, dialog]);

  return (
    <Dialog ref={dialog} title="Change dates" sub="Dates can change only while the cutoff is Open.">
      <form key={result.at ?? "initial"} action={action} className="mt-5">
        <CutoffDateFields
          id={id}
          values={v}
          errors={result.fields}
          others={props.others}
          restDays={props.restDays}
          holidays={props.holidays}
          today={props.today}
        />
        {result.error ? <p role="alert" className="mt-4 text-sm text-danger">{result.error}</p> : null}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={btnSecondary}>Cancel</button>
          <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Saving…" : "Save dates"}</button>
        </div>
      </form>
    </Dialog>
  );
}
