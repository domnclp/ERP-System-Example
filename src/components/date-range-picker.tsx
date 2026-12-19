"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarMonth, ChevronLeft, ChevronRight, Close } from "@material-symbols-svg/react/w300";
import { addDays, toDate, toIso } from "@/lib/cutoffs";
import { formatFieldDate, formatLongDate, formatMonthYear } from "@/lib/dates";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
const shiftMonth = (iso: string, by: number) => {
  const d = toDate(monthStart(iso));
  d.setUTCMonth(d.getUTCMonth() + by);
  return toIso(d);
};

// Blank start and end mean every date.
export type DateRange = { start: string; end: string };

// "Nov 3, 2026", "Nov 3 – Nov 10, 2026", or "Dec 28, 2026 – Jan 4, 2027" across years.
export const rangeLabel = ({ start, end }: DateRange) =>
  start === end ? formatFieldDate(start)
    : `${start.slice(0, 4) === end.slice(0, 4) ? formatFieldDate(start).slice(0, -6) : formatFieldDate(start)} – ${formatFieldDate(end)}`;

// A quiet toolbar field (outlined with `outline`) that picks a first and a last day on the house calendar
// (documentation/design/components.md, Date fields). Days outside min and max can't be picked.
export function DateRangePicker({ value, onChange, today, min, max, outline, noClear }: {
  value: DateRange;
  onChange: (range: DateRange) => void;
  today: string;
  min?: string;
  max?: string;
  outline?: boolean;
  /** For a screen that always shows a range: no X to clear it. */
  noClear?: boolean;
}) {
  const clamp = (iso: string) => (min && iso < min ? min : max && iso > max ? max : iso);
  const [open, setOpen] = useState(false);
  // The first day picked, waiting for the last.
  const [first, setFirst] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState(() => clamp(value.start || today));
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const panel = useId();
  const off = (iso: string) => Boolean((min && iso < min) || (max && iso > max));
  const set = Boolean(value.start);

  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [open, focus]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function show() {
    setFocus(clamp(value.start || today));
    setOpen(true);
  }
  function close(refocus = true) {
    setOpen(false);
    setFirst(null);
    setHover(null);
    if (refocus) trigger.current?.focus();
  }
  function pick(iso: string) {
    if (off(iso)) return;
    if (!first) return setFirst(iso);
    onChange(first <= iso ? { start: first, end: iso } : { start: iso, end: first });
    close();
  }
  function move(to: string) {
    const next = clamp(to);
    setFocus(next);
    if (first) setHover(next);
  }
  function onKey(e: React.KeyboardEvent) {
    const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    if (step) {
      e.preventDefault();
      move(addDays(focus, step));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      move(shiftMonth(focus, e.key === "PageUp" ? -1 : 1));
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      // The first Escape drops a half-picked range; the next closes.
      if (first) { setFirst(null); setHover(null); } else close();
    }
  }

  // While picking, the range follows the pointer from the first day.
  const to = first ? (hover ?? first) : null;
  const [s, e] = first && to ? (first <= to ? [first, to] : [to, first]) : [value.start, value.end];
  const monthOf = monthStart(focus);
  const gridStart = addDays(monthOf, -toDate(monthOf).getUTCDay());
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(gridStart, w * 7 + d)));
  const nav = "inline-flex size-9 items-center justify-center rounded-md text-slate hover:bg-copy-2 hover:text-ink disabled:pointer-events-none disabled:opacity-30";
  const days = s && e ? Math.round((toDate(e).getTime() - toDate(s).getTime()) / 864e5) + 1 : 0;

  return (
    <div ref={wrapper} className="relative inline-flex items-center">
      <button ref={trigger} type="button" onClick={() => (open ? close() : show())} aria-haspopup="dialog" aria-expanded={open}
        aria-controls={open ? panel : undefined} aria-label={set ? `Dates, ${rangeLabel(value)}` : "Dates, every date"}
        className={`inline-flex h-8 items-center gap-1.5 rounded-md text-sm whitespace-nowrap tabular-nums focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${outline
          ? `border bg-surface pl-2.5 text-ink hover:bg-copy-2 ${set ? `border-link font-medium ${noClear ? "pr-2.5" : "pr-8"}` : "border-line pr-2.5"}`
          : set ? "bg-copy-2 pr-8 pl-2 font-medium text-ink hover:bg-copy-3" : "px-2 text-slate hover:bg-copy-2 hover:text-ink"} ${open ? "bg-copy-3" : ""}`}>
        <CalendarMonth width={15} height={15} aria-hidden="true" className="shrink-0" />
        {set ? rangeLabel(value) : "Every date"}
      </button>
      {set && !noClear ? (
        <button type="button" onClick={() => onChange({ start: "", end: "" })} aria-label="Show every date"
          className="absolute right-1 inline-grid size-6 place-items-center rounded text-slate hover:bg-copy-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-link">
          <Close width={14} height={14} aria-hidden="true" />
        </button>
      ) : null}

      {open ? (
        <div id={panel} role="dialog" aria-label="Choose dates" onKeyDown={onKey}
          className="absolute top-full right-0 z-30 mt-1.5 w-72 rounded-lg border border-hairline bg-surface p-3 shadow-float max-sm:left-0 max-sm:right-auto">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setFocus(shiftMonth(focus, -1))} disabled={Boolean(min && monthOf <= min)} aria-label="Previous month" className={nav}>
              <ChevronLeft width={16} height={16} aria-hidden="true" />
            </button>
            <p aria-live="polite" className="text-sm font-medium text-ink">{formatMonthYear(focus)}</p>
            <button type="button" onClick={() => setFocus(shiftMonth(focus, 1))} disabled={Boolean(max && shiftMonth(focus, 1) > max)} aria-label="Next month" className={nav}>
              <ChevronRight width={16} height={16} aria-hidden="true" />
            </button>
          </div>
          <div ref={grid} role="grid" aria-label={formatMonthYear(focus)} onPointerLeave={() => setHover(null)}>
            <div role="row" className="grid grid-cols-7">
              {WEEKDAYS.map((w) => (
                <span key={w} role="columnheader" aria-label={w} className="pb-1 text-center text-xs text-slate">{w.slice(0, 2)}</span>
              ))}
            </div>
            {weeks.map((week) => (
              <div key={week[0]} role="row" className="grid grid-cols-7 pt-0.5">
                {week.map((iso, d) => {
                  const inMonth = iso.slice(0, 7) === focus.slice(0, 7);
                  const end = iso === s || iso === e;
                  const inside = Boolean(s && e && s <= iso && iso <= e);
                  // The shaded band runs between the two ends and breaks at the week's edges.
                  const band = inside && s !== e
                    ? `bg-active ${iso === s || d === 0 ? "rounded-l-md" : ""} ${iso === e || d === 6 ? "rounded-r-md" : ""}`
                    : "";
                  return (
                    <span key={iso} role="gridcell" aria-selected={inside} className={inMonth ? band : ""}>
                      {inMonth ? (
                        <button type="button" data-day={iso} tabIndex={iso === focus ? 0 : -1} disabled={off(iso)}
                          onClick={() => pick(iso)} onPointerEnter={() => first && setHover(iso)}
                          aria-label={formatLongDate(iso)}
                          className={`h-9 w-full rounded-md text-sm tabular-nums transition-colors disabled:cursor-not-allowed disabled:text-placeholder ${end ? "bg-navy-800 font-medium text-on-navy" : "text-ink hover:bg-copy-3"} ${iso === today && !end ? "font-semibold underline underline-offset-4" : ""}`}>
                          {toDate(iso).getUTCDate()}
                        </button>
                      ) : null}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <p aria-live="polite" className="mt-2 border-t border-rule pt-2 text-xs text-slate">
            {first ? "Pick the last day." : days ? `${days} ${days === 1 ? "day" : "days"} picked. Pick a new first day to change it.` : "Pick the first day."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
