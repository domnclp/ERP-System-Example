"use client";

import { useActionState, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/components/confirm-dialog";
import { btnPrimary, btnSecondary, input } from "@/components/ui";
import { reviewBlocked } from "@/lib/cutoffs";
import type { FormResult } from "@/lib/forms";
import { approveCutoff, lockCutoff, reviewCounts, sendBack, sendForReview } from "../../run-actions";

type Status = "open" | "in_review" | "approved" | "locked";

export type RunSummary = {
  /** "October 16–31" */
  period: string;
  net: string;
  headcount: number;
  /** Payslips with warnings. */
  warned: number;
  /** Employees whose attendance the Attendance page marks "Needs a look". */
  attendance: number;
  /** Overtime, time and day requests not yet decided. */
  requestsWaiting: number;
};

export function RunControls({
  cutoffId,
  status,
  can,
  summary: loaded,
}: {
  cutoffId: string;
  status: Status;
  can: { edit: boolean; approve: boolean };
  summary: RunSummary;
}) {
  const [result, setResult] = useState<FormResult | null>(null);
  const [backTo, setBackTo] = useState<"open" | "in_review" | null>(null);
  const [dialog, confirm] = useConfirm();
  const [checking, startChecking] = useTransition();
  const router = useRouter();
  // PAY-19: Payroll Approve covers every step; Payroll Edit only Open and In review.
  const canReview = can.edit || can.approve;

  // The dialog restates what's being moved, so nobody approves the wrong cutoff.
  // Its figures are read again on the press, so changes made since the page
  // loaded (attendance on another page, a new rate) show at once.
  const ask = (title: string, what: string, confirmLabel: string, pendingLabel: string, fn: () => Promise<FormResult>) =>
    startChecking(async () => {
      const fresh = await reviewCounts(cutoffId).catch(() => null);
      if (!fresh) {
        setResult({ error: "Couldn't load the cutoff totals. Try again." });
        return;
      }
      const summary = { ...loaded, ...fresh };
      const gatesRequests = status === "open" || status === "in_review";
      router.refresh();
      confirm({
        title,
        confirmLabel,
        pendingLabel,
        disabled: gatesRequests && (status === "open" ? reviewBlocked(fresh) : fresh.requestsWaiting > 0),
        run: async () => setResult(await fn()),
        body: (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
              <dt className="text-slate">Cutoff</dt>
              <dd>{summary.period}</dd>
              <dt className="text-slate">Net pay</dt>
              <dd className="font-semibold tabular-nums">{summary.net}</dd>
              <dt className="text-slate">Employees</dt>
              <dd className="tabular-nums">{summary.headcount}</dd>
              <dt className="text-slate">Payslips to check</dt>
              <dd className={summary.warned ? "font-medium text-notice-ink" : ""}>
                {summary.warned ? `${summary.warned} ${summary.warned === 1 ? "payslip" : "payslips"}` : "None"}
              </dd>
              <dt className="text-slate">Attendance to check</dt>
              <dd className={summary.attendance ? "font-medium text-notice-ink" : ""}>
                {summary.attendance ? `${summary.attendance} ${summary.attendance === 1 ? "employee" : "employees"}` : "None"}
              </dd>
              {gatesRequests ? (
                <>
                  <dt className="text-slate">Requests waiting</dt>
                  <dd className={summary.requestsWaiting ? "font-medium text-notice-ink" : ""}>{summary.requestsWaiting}</dd>
                </>
              ) : null}
            </dl>
            {status === "open" && reviewBlocked(summary) ? (
              <p role="alert" className="mt-4 rounded-md border border-notice-line bg-notice-bg p-3 font-medium text-notice-ink">
                Can&apos;t send for review yet. Check the attendance and decide the waiting requests first.
              </p>
            ) : null}
            <p className="mt-4">{status === "in_review" && summary.requestsWaiting ? "Send this cutoff back to Open to decide its waiting requests." : what}</p>
          </>
        ),
      });
    });

  return (
    // The form and messages float under the buttons, so they never push the page down.
    <div className="relative">
      <div className="flex flex-wrap justify-end gap-1">
        {status === "in_review" && canReview ? (
          <button type="button" onClick={() => setBackTo(backTo ? null : "open")} className={btnSecondary}>
            Send back to Open
          </button>
        ) : null}
        {status === "approved" && can.approve ? (
          <button type="button" onClick={() => setBackTo(backTo ? null : "in_review")} className={btnSecondary}>
            Undo approval
          </button>
        ) : null}
        {status === "open" && canReview ? (
          <button
            type="button"
            onClick={() =>
              ask(
                "Send for review?",
                "Attendance becomes read-only until the cutoff is sent back.",
                `Send ${loaded.period} for review`,
                "Sending…",
                () => sendForReview(cutoffId),
              )
            }
            disabled={checking}
            aria-busy={checking}
            className={btnPrimary}
          >
            Send for review
          </button>
        ) : null}
        {status === "in_review" && can.approve ? (
          <button
            type="button"
            onClick={() =>
              ask(
                "Approve payroll?",
                "Every payslip is saved exactly as it is now. Later changes to rates, holidays or settings won't alter them.",
                `Approve ${loaded.period}`,
                "Approving…",
                () => approveCutoff(cutoffId),
              )
            }
            disabled={checking}
            aria-busy={checking}
            className={btnPrimary}
          >
            Approve payroll
          </button>
        ) : null}
        {status === "approved" && can.approve ? (
          <button
            type="button"
            onClick={() =>
              ask(
                "Lock cutoff?",
                "A locked cutoff never changes again. Later corrections go in adjustments / others on a later cutoff.",
                `Lock ${loaded.period}`,
                "Locking…",
                () => lockCutoff(cutoffId),
              )
            }
            disabled={checking}
            aria-busy={checking}
            className={btnPrimary}
          >
            Lock cutoff
          </button>
        ) : null}
      </div>
      {dialog}
      {backTo || result?.error || result?.ok ? (
        <div className="absolute right-0 top-full z-20 mt-1.5 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-lg border border-hairline bg-surface p-3 shadow-float">
          {backTo ? <BackForm cutoffId={cutoffId} to={backTo} onDone={() => setBackTo(null)} /> : null}
          {result?.error ? <p role="alert" className="text-sm text-danger">{result.error}</p> : null}
          {result?.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
          {!backTo ? (
            <button type="button" onClick={() => setResult(null)} className="self-end text-sm font-medium text-link hover:underline">
              Dismiss
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function BackForm({ cutoffId, to, onDone }: { cutoffId: string; to: "open" | "in_review"; onDone: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(sendBack.bind(null, cutoffId, to), {});
  const id = useId();
  if (result.ok) {
    return (
      <p role="status" className="text-sm text-ink">
        {result.ok}{" "}
        <button type="button" onClick={onDone} className="font-medium text-link hover:underline">Done</button>
      </p>
    );
  }
  return (
    <form action={action} className="flex w-full flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {to === "open" ? "Why is it going back to Open?" : "Why undo the approval? The saved payslips will be set aside."}
      </label>
      <input id={id} name="reason" required autoComplete="off" placeholder="Paolo’s Oct 20 attendance was wrong" className={input} />
      {result.error ? <p role="alert" className="text-sm text-danger">{result.error}</p> : null}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className={btnSecondary}>Cancel</button>
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Sending…" : "Send back"}</button>
      </div>
    </form>
  );
}
