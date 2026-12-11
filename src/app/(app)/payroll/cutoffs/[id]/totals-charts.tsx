"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

/** One part of a chart, formatted on the server (amounts are Decimals there). */
export type ChartPart = {
  key: string;
  label: string;
  colour: string;
  amount: string;
  percent: string;
  /** Its share of the whole, 0 to 1; 0 isn't drawn. */
  share: number;
  /** Shown beside the label while the part is active, such as "6 days". */
  detail?: string | null;
};

const EASE = "duration-200 ease-out motion-reduce:transition-none";

// The part being looked at (interactive-totals-charts tickets 01 and 03): set by
// pointing, a tap, keyboard focus or a legend row; cleared by Escape, the
// pointer leaving, focus leaving or a tap outside. Arrow keys move between the
// drawn parts, which share one tab stop.
export function useActivePart(parts: { share: number }[]) {
  const [active, setActive] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const drawn = parts.flatMap((p, i) => (p.share > 0 ? [i] : []));

  useEffect(() => {
    if (active === null) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [active]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      setActive(null);
      (document.activeElement as HTMLElement | null)?.blur();
      return;
    }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || active === null) return;
    e.preventDefault();
    const next = drawn[(drawn.indexOf(active) + step + drawn.length) % drawn.length]!;
    root.current?.querySelector<HTMLElement>(`[data-part="${next}"]`)?.focus();
  };

  return {
    active,
    rootProps: {
      ref: root,
      onKeyDown,
      onPointerLeave: () => setActive(null),
      onBlur: (e: React.FocusEvent) => {
        if (!root.current?.contains(e.relatedTarget as Node)) setActive(null);
      },
    },
    // On a drawn part: one tab stop for them all, on the active part or the first.
    partProps: (i: number) => ({
      "data-part": i,
      tabIndex: i === (active ?? drawn[0]) ? 0 : -1,
      onPointerEnter: () => setActive(i),
      onFocus: () => setActive(i),
      onClick: () => setActive(i),
    }),
    rowProps: (i: number) => (parts[i]!.share > 0 ? { onPointerEnter: () => setActive(i), onClick: () => setActive(i) } : {}),
  };
}

// Every part with its amount and percent, ₱0 ones dimmed with a dash: what
// screen readers get, and the active part's row is highlighted.
function Legend({
  caption,
  parts,
  active,
  rowProps,
  dense = false,
  fill = false,
}: {
  caption: string;
  parts: ChartPart[];
  active: number | null;
  rowProps: (i: number) => object;
  /** 12px rows and no percent column, for a long list such as 14 departments. */
  dense?: boolean;
  /** 13px rows that spread to the height of the card around them. */
  fill?: boolean;
}) {
  const pad = dense ? "py-0" : "py-0.5";
  return (
    <table className={`grow tabular-nums ${dense ? "text-xs" : fill ? "h-full w-full text-[13px]" : "text-sm"}`}>
      <caption className="sr-only">{caption}</caption>
      <tbody>
        {parts.map((p, i) => (
          <tr
            key={p.key}
            {...rowProps(i)}
            className={`transition-[background-color,opacity] ${EASE} ${p.share > 0 ? "text-ink" : "text-slate"} ${i === active ? "bg-copy-2" : ""} ${active !== null && i !== active ? "opacity-50" : ""}`}
          >
            {/* The label takes the spare width, so the amounts line up. */}
            <th scope="row" className={`w-full rounded-l-md ${pad} pr-2 pl-1.5 text-left font-normal`}>
              <span className="inline-flex items-start gap-1.5">
                <span
                  aria-hidden="true"
                  className="mt-[0.35em] size-2.5 flex-none rounded-sm"
                  style={p.share > 0 ? { background: p.colour } : { boxShadow: "inset 0 0 0 1px var(--line)" }}
                />
                <span>
                  <span className="whitespace-nowrap">{p.label}</span>
                  {i === active && p.detail ? <span className="text-slate"> · {p.detail}</span> : null}
                </span>
              </span>
            </th>
            <td className={`${pad} text-right whitespace-nowrap ${dense ? "rounded-r-md pr-1.5" : ""}`}>{p.amount}</td>
            {/* Its own gap, so a narrow column never runs the amount into the percent.
                Dense drops it to stay beside the ring; the ring's middle still shows it. */}
            {dense ? null : (
              <td className={`rounded-r-md ${pad} pr-1.5 pl-3 text-right whitespace-nowrap text-slate`}>
                <span className="inline-block w-12">{p.share > 0 ? p.percent : "–"}</span>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const C = 88;
const R = 78;
const HOLE = 52;
const ARC = R + 7;
// Rounded to 0.001: the server's and the browser's sin and cos can differ in
// the last digit, which made the SSR'd path text mismatch on hydration.
const round = (v: number) => Math.round(v * 1000) / 1000;
const at = (turn: number, r: number) => `${round(C + r * Math.sin(turn * 2 * Math.PI))} ${round(C - r * Math.cos(turn * 2 * Math.PI))}`;
const ringSlice = (a: number, b: number) =>
  `M${at(a, R)} A${R} ${R} 0 ${b - a > 0.5 ? 1 : 0} 1 ${at(b, R)} L${at(b, HOLE)} A${HOLE} ${HOLE} 0 ${b - a > 0.5 ? 1 : 0} 0 ${at(a, HOLE)} Z`;

/**
 * The deductions donut (interactive-totals-charts ticket 01): the total in the
 * middle; the active slice grows out with a thin arc beside it, the others dim,
 * and the middle shows its amount, name and percent.
 */
export function DeductionsDonut({
  parts,
  total,
  label = "Deductions by kind",
  caption = "total deductions",
  emptyText = "No entry yet",
  dense = false,
  fill = false,
}: {
  parts: ChartPart[];
  total: string;
  /** What the chart is, for screen readers and the legend. */
  label?: string;
  /** Under the total in the middle. */
  caption?: string;
  emptyText?: string;
  dense?: boolean;
  /** In a card of its own height (Payroll's Deductions card): the legend's rows
   *  spread to that height; in a card 404px wide or less the legend is hidden
   *  on screen and the ring takes the space. */
  fill?: boolean;
}) {
  const { active, rootProps, partProps, rowProps } = useActivePart(parts);
  const on = active === null ? null : parts[active]!;
  const whole = parts.filter((p) => p.share > 0).length === 1;
  const empty = parts.every((p) => p.share <= 0);
  const slices = parts.map((p, i) => {
    const from = parts.slice(0, i).reduce((a, q) => a + q.share, 0);
    return { from, to: from + p.share };
  });

  return (
    // The ring takes what the legend (about 17.75rem) leaves, up to 11rem, so a
    // column narrowed by the Expanded sidebar keeps the legend beside it. Its
    // middle text scales with the ring. In `fill` mode the card's body (the
    // card minus 40px of padding) is the container. The legend is 264px wide and
    // the ring at least 88px, so under 365px (a 405px card) the legend is hidden.
    <div {...rootProps} className={`@container ${fill ? "flex flex-1" : ""}`}>
      <div className={fill ? "flex flex-1 items-center justify-center gap-3 @min-[365px]:justify-start" : "flex flex-wrap items-center gap-3"}>
      <div
        className={`relative flex-none @container/ring ${
          fill
            ? "size-[clamp(120px,100cqw,190px)] @min-[365px]:size-[clamp(88px,calc(100cqw_-_276px),190px)]"
            : dense
              ? "size-32"
              : "size-[clamp(7.5rem,calc(100cqw_-_17.75rem),11rem)]"
        }`}
      >
        <svg viewBox="0 0 176 176" className="size-full overflow-visible" role="group" aria-label={label}>
          {/* Nothing to split yet: a grey ring. */}
          {empty ? <circle cx={C} cy={C} r={(R + HOLE) / 2} fill="none" stroke="var(--copy-2)" strokeWidth={R - HOLE} /> : null}
          {parts.map((p, i) => {
            if (p.share <= 0) return null;
            const { from, to } = slices[i]!;
            const lit = i === active;
            return (
              <g key={p.key}>
                <path
                  {...partProps(i)}
                  role="img"
                  aria-label={`${p.label}, ${p.amount}, ${p.percent}`}
                  d={whole ? `M${C} ${C - R} A${R} ${R} 0 1 1 ${C - 0.01} ${C - R} L${C - 0.01} ${C - HOLE} A${HOLE} ${HOLE} 0 1 0 ${C} ${C - HOLE} Z` : ringSlice(from, to)}
                  fill={p.colour}
                  stroke="var(--surface)"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  className={`cursor-pointer outline-none transition-[scale,opacity] ${EASE} ${lit ? "scale-[1.05] motion-reduce:scale-100" : ""} ${on && !lit ? "opacity-35" : ""}`}
                  style={{ transformBox: "view-box", transformOrigin: "center" }}
                />
                {/* The thin arc just outside the active slice; it also marks keyboard focus. */}
                <path
                  aria-hidden="true"
                  d={whole ? `M${C} ${C - ARC} A${ARC} ${ARC} 0 1 1 ${C - 0.01} ${C - ARC}` : `M${at(from + 0.006, ARC)} A${ARC} ${ARC} 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to - 0.006, ARC)}`}
                  fill="none"
                  stroke={p.colour}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  className={`pointer-events-none transition-opacity ${EASE} ${lit ? "opacity-100" : "opacity-0"}`}
                />
              </g>
            );
          })}
        </svg>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
          {empty ? (
            <span className="text-sm leading-tight font-medium text-slate">{emptyText}</span>
          ) : (
            <>
              <span className="text-[min(1rem,9.5cqw)] leading-tight font-semibold text-ink">{on ? on.amount : total}</span>
              <span className="max-w-[62%] text-[min(0.75rem,7cqw)] leading-snug text-slate">{on ? `${on.label} · ${on.percent}` : caption}</span>
            </>
          )}
        </div>
      </div>
      {fill ? (
        <div className="flex min-w-0 flex-1 self-stretch @max-[364px]:sr-only">
          <Legend caption={label} parts={parts} active={active} rowProps={rowProps} fill />
        </div>
      ) : (
        <Legend caption={label} parts={parts} active={active} rowProps={rowProps} dense={dense} />
      )}
      </div>
    </div>
  );
}
