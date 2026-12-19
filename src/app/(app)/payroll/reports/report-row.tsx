"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowOutward, Check, CheckCircle, ChevronRight, KeyboardArrowDown } from "@material-symbols-svg/react/w300";
import { StatusBadge } from "@/components/status";
import { nameLink } from "@/components/ui";
import type { CardStep, ReportCard } from "@/lib/report-cards";

/** A ReportCard with its figures already written as pesos, so it can cross to the browser. */
export type Row = Omit<ReportCard, "figures"> & { figures: { label: string; value: string | null }[] };

const link = "inline-flex items-center gap-1 text-sm font-medium text-link hover:text-link-hover";

// One report row (design/reports.md › Report row): the name and due status,
// the figure boxes, then the progress, the next step and its action link.
// Show more opens the numbered steps.
export function ReportRow({ row }: { row: Row }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const next = row.steps.findIndex((s) => !s.done);
  const done = row.steps.filter((s) => s.done).length;
  const step = row.steps[next];
  const late = Boolean(step?.late);
  return (
    <article aria-label={row.title} className={`flex flex-col justify-center rounded-lg border bg-surface px-6 py-5 lg:flex-1 ${row.late ? "border-danger" : "border-hairline"}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <h3 className="font-display text-2xl font-semibold text-ink">
            <Link href={row.href} className="underline-offset-4 hover:underline">
              {row.title}
            </Link>
          </h3>
          <StatusBadge tone={row.status.tone} icon={row.status.tone === "green" ? CheckCircle : undefined}>
            {row.status.label}
          </StatusBadge>
        </div>
        {row.figures.length ? (
          <dl className="flex justify-end gap-2 max-sm:w-full">
            {row.figures.map((f) => (
              <div key={f.label} className="w-38 rounded-md border border-rule px-3 py-1.5 max-sm:w-auto max-sm:flex-1">
                <dt className="text-xs text-slate">{f.label}</dt>
                <dd className={`text-base font-semibold tabular-nums ${f.value ? "text-entered" : "text-faint"}`}>{f.value ?? "–"}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span aria-hidden="true" className="flex w-[7.5rem] gap-1">
            {row.steps.map((s, i) => (
              <span key={s.label} className={`h-1.5 flex-1 rounded-full ${s.done ? "bg-pay-net" : i === next ? (late ? "bg-danger" : "bg-navy-800") : "bg-rule"}`} />
            ))}
          </span>
          <span className="text-sm whitespace-nowrap text-slate tabular-nums">
            {done} of {row.steps.length} steps done
          </span>
          {step ? (
            <>
              <span aria-hidden="true" className="h-5 w-px bg-hairline" />
              <span className={`text-sm font-medium ${late ? "text-danger" : "text-ink"}`}>Next step: {step.label}</span>
            </>
          ) : null}
        </div>
        <div className="flex items-center gap-2.5">
          {step ? (
            <>
              <Link href={step.href} className={`${link} underline underline-offset-3`}>
                {step.action}
                <ArrowOutward width={14} height={14} aria-hidden="true" />
              </Link>
              <span aria-hidden="true" className="h-[1.125rem] w-px bg-hairline" />
            </>
          ) : null}
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={id} className={link}>
            {open ? "Show less" : "Show more"}
            <span className="sr-only"> for {row.title}</span>
            <KeyboardArrowDown width={14} height={14} aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      <div id={id} hidden={!open} className="mt-5 border-t border-hairline pt-5">
        <Steps steps={row.steps} next={next} />
        <div className="mt-2 flex justify-end">
          <Link href={row.href} className={`inline-flex items-center gap-1 text-sm ${nameLink}`}>
            View {row.title}
            <ChevronRight width={14} height={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

// The numbered steps: green checks for done, the next step's ring in navy (red when late).
function Steps({ steps, next }: { steps: CardStep[]; next: number }) {
  return (
    <ol className="flex flex-col">
      {steps.map((s, i) => {
        const isNext = i === next;
        const late = isNext && s.late;
        return (
          <li key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 ? <span aria-hidden="true" className={`absolute top-6 bottom-0.5 left-[9px] w-0.5 ${s.done ? "bg-pay-net" : "bg-rule"}`} /> : null}
            <span
              aria-hidden="true"
              className={`grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] text-[0.6875rem] font-bold ${
                s.done ? "border-pay-net bg-pay-net text-surface" : `bg-surface ${late ? "border-danger text-danger" : isNext ? "border-navy-800 text-navy-800" : "border-line text-slate"}`
              }`}
            >
              {s.done ? <Check width={11} height={11} /> : i + 1}
            </span>
            <div className="flex min-w-0 flex-col items-start gap-0.5">
              <Link href={s.href} className={`text-sm leading-snug hover:underline ${late ? "font-medium text-danger" : isNext ? "font-medium text-ink" : s.done ? "text-ink" : "text-slate"}`}>
                <span className="sr-only">{s.done ? "Done: " : late ? "Late: " : isNext ? "Next: " : "To do: "}</span>
                {s.label}
              </Link>
              {(s.done || isNext) && s.note ? <p className="text-xs leading-snug text-slate">{s.note}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
