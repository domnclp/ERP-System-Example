"use client";

import { useActivePart } from "@/app/(app)/payroll/cutoffs/[id]/totals-charts";
import { formatDate, formatMonthYear } from "@/lib/dates";
import type { monthEndValues } from "@/lib/inventory";
import { formatPeso } from "@/lib/money";

type Month = ReturnType<typeof monthEndValues>[number];

const LINES = [
  { key: "office", label: "Office", colour: "var(--chart-indigo)" },
  { key: "materials", label: "Materials", colour: "var(--chart-saffron)" },
] as const;

/**
 * INV-1: Inventory value over time. One line per stockroom through each month's end value. Pointing at a month,
 * tapping it or focusing it (one tab stop, arrow keys between months, the same as Payroll's charts) shows that
 * month's two values; otherwise today's.
 */
export function ValueChart({ months }: { months: Month[] }) {
  const { active, rootProps, partProps } = useActivePart(months.map(() => ({ share: 1 })));
  const today = months.at(-1)!;
  const on = active === null ? today : months[active]!;

  // Numbers here only place marks on the chart; every amount shown is a Decimal string from the server.
  const top = Math.max(...months.flatMap((m) => [Number(m.office), Number(m.materials)])) * 1.1 || 1;
  const x = (i: number) => (months.length === 1 ? 50 : (i / (months.length - 1)) * 100);
  const y = (v: string) => (1 - Number(v) / top) * 100;
  const path = (key: "office" | "materials") => months.map((m, i) => `${i ? "L" : "M"}${x(i)} ${y(m[key])}`).join("");
  const when = (m: Month) => (m === today ? "Today" : formatDate(m.end));

  const first = months[0]!;
  const summary = `From ${formatMonthYear(first.end)} to today, Office went from ${formatPeso(first.office)} to ${formatPeso(today.office)} and Materials from ${formatPeso(first.materials)} to ${formatPeso(today.materials)}.`;

  return (
    <div {...rootProps} className="mt-1 flex flex-1 flex-col text-sm tabular-nums">
      <p aria-live="polite" className="text-xs text-slate">{when(on)}</p>
      <p className="sr-only">{summary}</p>
      <dl>
        {LINES.map((l) => (
          <div key={l.key} className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-1.5 text-slate">
              <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: l.colour }} />
              {l.label}
            </dt>
            <dd className="whitespace-nowrap text-ink">{formatPeso(on[l.key])}</dd>
          </div>
        ))}
      </dl>
      <div className="relative mt-auto h-10 pt-2">
        <div className="relative size-full">
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            {LINES.map((l) => (
              <path key={l.key} d={path(l.key)} fill="none" stroke={l.colour} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            ))}
          </svg>
          <ul role="group" aria-label="Month-end values">
            {months.map((m, i) => (
              <li key={m.month}
                {...partProps(i)}
                aria-label={`${when(m)}: Office ${formatPeso(m.office)}, Materials ${formatPeso(m.materials)}`}
                style={{ left: `${x(i)}%`, width: `${100 / months.length}%` }}
                className="group absolute inset-y-0 -translate-x-1/2 cursor-pointer outline-none">
                <span aria-hidden="true" className={`absolute inset-y-0 left-1/2 w-px bg-hairline ${active === i ? "" : "hidden"}`} />
                {LINES.map((l) => (
                  <span key={l.key} aria-hidden="true"
                    style={{ top: `${y(m[l.key])}%`, background: l.colour }}
                    className={`absolute left-1/2 size-2 -translate-1/2 rounded-full border border-surface group-focus-visible:outline-2 group-focus-visible:outline-offset-1 group-focus-visible:outline-ink ${active === i || (active === null && m === today) ? "" : "hidden"}`} />
                ))}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
