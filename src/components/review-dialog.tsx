"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Dialog } from "./dialog";
import { btnApprove, btnPrimary, btnReject, btnSecondary } from "./ui";

export type ReviewTone = "green" | "navy" | "red";
export type ReviewChoice = {
  title: string;
  hint: string;
  tone: ReviewTone;
  /** Fields shown under the cards while this one is picked. */
  extra?: React.ReactNode;
  validate?: () => boolean;
  run: () => Promise<unknown>;
};
export type Review = {
  title: string;
  /** The long date, under the title. */
  date: string;
  /** The summary box: the amount, then the reason. */
  amount: { label: string; value: string };
  reason: string | null;
  choices: ReviewChoice[];
};

// Each tone as the choice's own colour: its text, its picked card, and the Confirm decision button.
const TONE: Record<ReviewTone, { text: string; picked: string; confirm: string }> = {
  green: { text: "text-pay-net", picked: "has-checked:border-pay-net has-checked:bg-pay-net/10", confirm: btnApprove },
  navy: { text: "text-tag-ink", picked: "has-checked:border-tag-ink has-checked:bg-tag-bg", confirm: btnPrimary },
  red: { text: "text-brick", picked: "has-checked:border-brick has-checked:bg-holiday-bg", confirm: btnReject },
};

// Decide a request in a dialog (design/components.md › Dialogs): a summary, radio cards
// that carry no icons, extra fields for the picked card, and a Confirm decision button in
// the picked card's colour. `open(review)`; render `dialog` once.
export function useReview() {
  const ref = useRef<HTMLDialogElement>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const name = useId();

  useEffect(() => {
    if (review) ref.current?.showModal();
  }, [review]);
  // Forget the review once the dialog closes, as useConfirm does.
  useEffect(() => {
    const d = ref.current;
    const forget = () => setReview(null);
    d?.addEventListener("close", forget);
    return () => d?.removeEventListener("close", forget);
  }, []);

  const choice = review && picked !== null ? review.choices[picked] : null;
  const dialog = (
    <Dialog ref={ref} title={review?.title ?? ""} sub={review?.date} narrow large>
      {review ? (
        <>
          <dl className="mt-4 rounded-lg bg-mist px-4 text-sm">
            <div className="flex items-baseline justify-between gap-4 py-3.5">
              <dt className="text-slate">{review.amount.label}</dt>
              <dd className="text-right font-bold text-ink">{review.amount.value}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-t border-hairline py-3.5">
              <dt className="text-slate">Reason</dt>
              <dd className="text-right text-slate">{review.reason ?? "No reason given"}</dd>
            </div>
          </dl>
          <fieldset className="mt-5 text-sm" disabled={pending}>
            <legend className="mb-2.5 font-semibold text-ink">Select a decision</legend>
            <div className="grid gap-2">
              {review.choices.map((c, i) => (
                <div key={c.title} className="lg:relative">
                <label className={`grid cursor-pointer grid-cols-[1fr_18px] items-center gap-x-3 rounded-lg border border-hairline px-3.5 py-3 transition-colors duration-150 ease-out motion-reduce:transition-none hover:border-line has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-link ${TONE[c.tone].text} ${TONE[c.tone].picked}`}>
                  <input type="radio" name={name} checked={picked === i} onChange={() => setPicked(i)} className="peer sr-only" />
                  <span className="font-semibold">{c.title}</span>
                  <span aria-hidden="true" className="col-start-2 row-span-2 row-start-1 size-[18px] rounded-full border-[1.5px] border-copy-edge bg-surface transition-[border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none peer-checked:border-current peer-checked:shadow-[inset_0_0_0_5px_var(--color-surface),inset_0_0_0_9px_currentColor]" />
                  <span className="text-xs text-slate">{c.hint}</span>
                </label>
                {/* Beside the picked card from 1024px so the dialog keeps its height; under it below that. */}
                {picked === i && c.extra ? <div className="mt-3 text-ink transition-[opacity,translate] duration-150 ease-out starting:opacity-0 motion-safe:lg:starting:-translate-x-2 lg:absolute lg:top-0 lg:left-[calc(100%+1.25rem+0.75rem)] lg:mt-0 lg:w-72 lg:rounded-lg lg:border lg:border-hairline lg:bg-surface lg:p-4">{c.extra}</div> : null}
                </div>
              ))}
            </div>
          </fieldset>
          <div className="mt-5 -mb-5 -mx-5 flex justify-end gap-2 border-t border-hairline px-5 py-4">
            <button type="button" disabled={pending} onClick={() => ref.current?.close()} className={btnSecondary}>Cancel</button>
            <button
              type="button"
              disabled={pending || !choice}
              onClick={() => {
                if (!choice || (choice.validate && !choice.validate())) return;
                startTransition(async () => {
                  await choice.run();
                  ref.current?.close();
                });
              }}
              className={`${choice ? TONE[choice.tone].confirm : btnPrimary} disabled:cursor-not-allowed`}
            >
              {pending ? "Saving…" : "Confirm decision"}
            </button>
          </div>
        </>
      ) : null}
    </Dialog>
  );

  return [dialog, (r: Review) => { setPicked(null); setReview(r); }] as const;
}
