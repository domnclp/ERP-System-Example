"use client";

import { useState, type ReactNode } from "react";
import { useActivePart } from "./totals-charts";

export type WorkflowStep = {
  key: string;
  label: string;
  state: "done" | "current" | "later";
  /** The 12px line under the dot: when it was finished, "Now", or what it needs. */
  sub: string;
  /** What the step means, shown under the line while it's looked at. */
  what: ReactNode;
  /** For a done step, who finished it and when, and its note. */
  extra: string | null;
};

const EASE = "duration-200 ease-out motion-reduce:transition-none";
const EVERY = [{ share: 1 }, { share: 1 }, { share: 1 }, { share: 1 }];
// Each step's own colour (globals.css, --step-*), set as --step on its row.
const COLOUR: Record<string, string> = {
  open: "var(--step-open)",
  in_review: "var(--step-review)",
  approved: "var(--step-approved)",
  locked: "var(--step-locked)",
};

// Payroll previews a step. Help keeps the selected step visible while you read.
export function WorkflowSteps({
  steps,
  now,
  initialStep,
}: { steps: WorkflowStep[] } & ({ now: string; initialStep?: never } | { now?: never; initialStep: number })) {
  const { active, rootProps, partProps } = useActivePart(EVERY);
  const [selected, setSelected] = useState(initialStep);
  const displayed = selected ?? active;
  const on = displayed === null ? null : steps[displayed];

  return (
    <div {...rootProps}>
      {/* Four equal columns; a line under a dot wraps in a narrow card. */}
      <ol className="grid grid-cols-4">
        {steps.map((s, i) => (
          <li
            key={s.key}
            aria-current={s.state === "current" ? "step" : undefined}
            style={{ "--step": COLOUR[s.key] } as React.CSSProperties}
            className={`min-w-0 ${i < steps.length - 1 ? "pr-2" : ""}`}
          >
            <button
              type="button"
              {...partProps(i)}
              {...(selected === undefined ? {} : {
                "aria-pressed": selected === i,
                onClick: () => setSelected(i),
              })}
              className="block w-full cursor-pointer rounded-sm text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link"
            >
              <span className="flex h-3 items-center" aria-hidden="true">
                <span
                  className={`size-3 flex-none rounded-full transition-[scale] ${EASE} ${i === displayed ? "scale-125 motion-reduce:scale-100" : ""} ${
                    s.state === "done"
                      ? "bg-(--step)"
                      : s.state === "current"
                        ? "bg-(--step) ring-3 ring-[color-mix(in_oklab,var(--step)_22%,var(--surface))]"
                        : `border-2 border-[color-mix(in_oklab,var(--step)_55%,var(--surface))] ${i === displayed ? "bg-(--step)" : "bg-surface"}`
                  }`}
                />
                {i < steps.length - 1 ? (
                  <span className={`-mr-2 h-0.5 flex-1 ${s.state === "done" ? "bg-(--step)" : "bg-hairline"}`} />
                ) : null}
              </span>
              <span className={`block transition-opacity ${EASE} ${selected === undefined && on && i !== active ? "opacity-40" : ""}`}>
              <span className={`mt-2 block text-sm ${s.state === "current" ? "font-semibold text-ink" : s.state === "done" ? "text-ink" : "text-slate"}`}>
                {s.label}
                {s.state === "done" ? <span className="sr-only">, done</span> : s.state === "current" ? <span className="sr-only">, current step</span> : null}
              </span>
              <span className="mt-0.5 block text-xs text-slate">{s.sub}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {/* Every version of the line sits in the same grid cell, so the space is
          always the longest one's and looking at a step never moves the page. */}
      <div aria-live="polite" className="mt-3 grid text-sm text-slate">
        {(now === undefined ? steps : [null, ...steps]).map((s) => {
          const shown = s ? on?.key === s.key : !on;
          return (
            <div key={s?.key ?? "now"} aria-hidden={!shown} className={`[grid-area:1/1] ${shown ? "" : "invisible"}`}>
              {s ? (
                <>
                  <span aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-full bg-(--step)" style={{ "--step": COLOUR[s.key] } as React.CSSProperties} />
                  <span className="font-semibold text-ink">{s.label}:</span>{" "}
                  {typeof s.what === "string" ? s.what : <div className="mt-2 text-base text-ink">{s.what}</div>}
                  {s.extra ? <span className="mt-0.5 block text-xs">{s.extra}</span> : null}
                </>
              ) : (
                now
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
