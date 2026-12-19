"use client";

import { useId } from "react";
import { Close } from "@material-symbols-svg/react/w300";

// A short form over the screen (documentation/design/components.md, Dialogs): a native
// <dialog> opened with ref.current.showModal(), so focus stays inside and
// Escape closes it. It lets floating calendars overflow it.
export function Dialog({
  ref,
  title,
  sub,
  narrow,
  large,
  closeText,
  children,
}: {
  ref: React.RefObject<HTMLDialogElement | null>;
  title: string;
  sub?: string;
  /** A short confirmation: 448px wide instead of 768px. */
  narrow?: boolean;
  /** An 18px title, for a dialog that is a task of its own (the review dialog). */
  large?: boolean;
  closeText?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      className={`m-auto w-[calc(100%-2rem)] ${narrow ? "max-w-md" : "max-w-3xl"} overflow-visible rounded-lg border border-hairline bg-surface p-5 text-ink backdrop:bg-backdrop`}
    >
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <h2 id={`${id}-title`} className={`${large ? "text-[18px]" : "text-base"} font-bold text-ink`}>{title}</h2>
          {sub ? <p className="mt-0.5 text-sm text-ink">{sub}</p> : null}
        </div>
        <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="-m-2 inline-flex size-11 items-center justify-center rounded-md text-slate hover:bg-copy-2 hover:text-ink">
          {closeText ?? <Close width={18} height={18} aria-hidden="true" />}
        </button>
      </div>
      {children}
    </dialog>
  );
}
