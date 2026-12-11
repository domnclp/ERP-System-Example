"use client";

import { useActivePart } from "@/app/(app)/payroll/cutoffs/[id]/totals-charts";
import { card } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import type { priceChart } from "@/lib/inventory";
import { formatPeso } from "@/lib/money";

type Chart = NonNullable<ReturnType<typeof priceChart>>;

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/**
 * INV-8: the item's Average unit price over the last 12 months as a step line, with each receipt's unit price as a dot.
 * Pointing at a dot, tapping it or focusing it (one tab stop, arrow keys between dots, the same as Payroll's charts)
 * shows its price, supplier and date in the headline; otherwise the latest average.
 */
export function PriceChart({ chart, unit }: { chart: Chart; unit: string }) {
  const { active, rootProps, partProps } = useActivePart(chart.dots.map(() => ({ share: 1 })));
  const on = active === null ? null : chart.dots[active]!;
  const each = (price: string) => `${formatPeso(price)} / ${unit}`;

  // Numbers here only place marks on the chart; every amount shown is a Decimal string from the server.
  const values = [...chart.steps.flatMap((s) => (s.average ? [Number(s.average)] : [])), ...chart.dots.map((d) => Number(d.price))];
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  const pad = (hi - lo || hi || 1) * 0.15;
  const [bottom, top] = [Math.max(0, lo - pad), hi + pad];
  const y = (v: string) => ((top - Number(v)) / (top - bottom)) * 100;
  const span = day(chart.to) - day(chart.from) || 1;
  const x = (iso: string) => ((day(iso) - day(chart.from)) / span) * 100;

  // A flat run per step, then a rise or drop to the next; a step with no average (stock at 0) breaks the line.
  let path = "";
  chart.steps.forEach((s, i) => {
    if (!s.average) return;
    const end = x(chart.steps[i + 1]?.on ?? chart.to);
    path += `${chart.steps[i - 1]?.average ? `V${y(s.average)}` : `M${x(s.on)} ${y(s.average)}`}H${end}`;
  });

  const summary = [
    chart.first
      ? `Average unit price over the last 12 months: from ${each(chart.first)} to ${chart.latest ? `${each(chart.latest)} now` : "none now, with no stock on hand"}.`
      : "No average unit price in the last 12 months.",
    chart.highest && chart.lowest
      ? `Receipt prices ran from ${each(chart.lowest)} to ${each(chart.highest)}.`
      : "No receipts in the last 12 months.",
  ].join(" ");

  return (
    <section aria-labelledby="price-chart" className={`${card} mb-6 px-5 py-4`}>
      <div {...rootProps}>
        <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div>
            <h2 id="price-chart" className="text-base font-semibold text-ink">Average unit price</h2>
            <p className="text-xs text-slate">Last 12 months</p>
          </div>
          <div aria-live="polite" className="text-right tabular-nums">
            <p className="text-xl leading-tight font-semibold text-ink">
              {on ? each(on.price) : chart.latest ? each(chart.latest) : "—"}
            </p>
            <p className="text-xs text-slate">
              {on ? `${on.supplier ?? "No supplier"} · ${formatDate(on.on)}` : chart.latest ? "Average now" : "No stock, so no average"}
            </p>
          </div>
        </div>
        <p className="sr-only">{summary}</p>
        <div className="flex gap-2">
          <div aria-hidden="true" className="flex w-16 flex-none flex-col justify-between text-right text-xs text-slate tabular-nums">
            <span>{formatPeso(top.toFixed(2))}</span>
            <span>{formatPeso(bottom.toFixed(2))}</span>
          </div>
          <div className="relative h-40 min-w-0 flex-1 border-y border-hairline">
            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              <path d={path} fill="none" stroke="var(--chart-indigo)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>
            <ul role="group" aria-label="Receipt prices">
              {chart.dots.map((d, i) => (
                <li key={d.id}
                  {...partProps(i)}
                  aria-label={`${formatDate(d.on)}, ${d.supplier ?? "no supplier"}, ${each(d.price)}`}
                  style={{ left: `${x(d.on)}%`, top: `${y(d.price)}%` }}
                  className={`group absolute flex size-6 -translate-1/2 cursor-pointer items-center justify-center rounded-full outline-none transition-opacity duration-200 ease-out motion-reduce:transition-none ${active !== null && active !== i ? "opacity-40" : ""}`}>
                  <span className={`size-2.5 rounded-full border-2 border-surface transition-[scale] duration-200 ease-out motion-reduce:transition-none group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ink ${active === i ? "scale-150" : ""}`} style={{ background: "var(--chart-saffron)" }} />
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div aria-hidden="true" className="mt-1.5 ml-18 flex justify-between text-xs text-slate">
          <span>{formatDate(chart.from)}</span>
          <span>{formatDate(chart.to)}</span>
        </div>
      </div>
    </section>
  );
}
