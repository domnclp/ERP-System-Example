"use client";

import { Fragment } from "react";
import { useActivePart, type ChartPart } from "@/app/(app)/payroll/cutoffs/[id]/totals-charts";

export function DepartmentWaffle({ parts, counted }: { parts: ChartPart[]; counted: number }) {
  const { active, rootProps, partProps } = useActivePart(parts);
  const current = active === null ? null : parts[active];

  const tile = (part: ChartPart, partIndex: number, tileIndex: number) => (
    <span key={tileIndex} className={`min-w-0 rounded-[2px] ${active !== null && active !== partIndex ? "opacity-25" : ""}`} style={{ background: part.colour }} />
  );

  return (
    <div {...rootProps} className="grid grid-cols-[minmax(0,28%)_minmax(0,1fr)] gap-x-3">
      <p className="col-span-2 h-5 truncate text-xs text-slate" aria-live="polite">
        {current ? `${current.label} · ${current.amount} · ${current.percent}` : null}
      </p>
      {counted === 0 ? <p className="col-span-2 text-sm text-slate">No employees on payroll.</p> : null}
      {counted > 0 ? (
        <div
          aria-hidden="true"
          className="grid h-[100px] auto-rows-fr gap-px"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.ceil(counted / 8))}, minmax(0, 1fr))` }}
        >
          {parts.map((part, i) => <Fragment key={part.key}>{Array.from({ length: Number(part.amount) }, (_, j) => tile(part, i, j))}</Fragment>)}
        </div>
      ) : null}
      <ul className="grid min-w-0 grid-flow-col grid-rows-[repeat(5,21px)] auto-cols-fr gap-x-2 text-xs tabular-nums">
        {parts.map((part, i) => (
          <li key={part.key} className="min-w-0">
            <button type="button" {...partProps(i)} disabled={!part.share}
              className={`flex min-h-5 w-full items-center gap-2 rounded px-1.5 text-left focus-visible:outline-2 focus-visible:outline-link ${active === i ? "bg-copy-2" : ""}`}
              aria-label={`${part.label}, ${part.amount}, ${part.percent}`}>
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ background: part.colour }} />
              <span className="min-w-0 truncate" title={part.label}>{part.label}</span>
              <span className="ml-auto">{part.amount}</span>
              <span className="hidden shrink-0 text-right text-slate @min-[64rem]:inline">{part.percent}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
