"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarMonth, ChevronLeft, ChevronRight } from "@material-symbols-svg/react/w300";
import { addDays, toDate, toIso } from "@/lib/cutoffs";
import { MONTHS, formatFieldDate, formatLongDate, formatMonthYear } from "@/lib/dates";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// What a day in the calendar says about itself: `off` days can't be picked,
// and `note` (a holiday's name, "Rest day") shows on hover and to screen readers.
// `cutoff` colours a day that already belongs to another cutoff.
export type CutoffTone = "past" | "current" | "upcoming";
export type DayInfo = { off?: boolean; note?: string; cutoff?: CutoffTone };

const CUTOFF_TONE: Record<CutoffTone, { day: string; dot: string; label: string }> = {
  past: { day: "bg-cutoff-past-bg text-cutoff-past-ink", dot: "bg-cutoff-past-bg ring-cutoff-past-ink/30", label: "Past cutoff" },
  current: { day: "bg-cutoff-current-bg text-cutoff-current-ink", dot: "bg-cutoff-current-bg ring-cutoff-current-ink/30", label: "Current cutoff" },
  upcoming: { day: "bg-cutoff-upcoming-bg text-cutoff-upcoming-ink", dot: "bg-cutoff-upcoming-bg ring-cutoff-upcoming-ink/30", label: "Upcoming cutoff" },
};

const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
const shiftMonth = (iso: string, by: number) => {
  const d = toDate(monthStart(iso));
  d.setUTCMonth(d.getUTCMonth() + by);
  return toIso(d);
};

// A date field with its own calendar, floating under the field
// (documentation/design/components.md, Date fields). It shows "Oct 15, 2026" and
// submits YYYY-MM-DD under `name`, as a native date input would.
export function DatePicker(props: {
  id: string;
  name: string;
  today: string;
  defaultValue?: string;
  // The month to open on while nothing is chosen.
  openTo?: string;
  // Days shaded as a period, so a pay day is picked against its cutoff.
  shade?: { start: string; end: string } | null;
  dayInfo?: (iso: string) => DayInfo;
  onChange?: (iso: string) => void;
  invalid?: boolean;
  describedBy?: string;
  // Which cutoff colours to explain under the calendar.
  legend?: CutoffTone[];
  // A year list in the header, for dates years back like a birthday.
  pickYear?: boolean;
}) {
  const [value, setValue] = useState(props.defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(value || props.openTo || props.today);
  const [above, setAbove] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const panel = useId();

  // Keyboard focus follows the focused day as it moves.
  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [open, focus]);

  // A click anywhere outside the field and its calendar closes the calendar.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function show() {
    setFocus(value || props.openTo || props.today);
    // Open upwards when the calendar (about 400px with its legend) wouldn't fit below the field.
    const box = trigger.current?.getBoundingClientRect();
    setAbove(Boolean(box && window.innerHeight - box.bottom < 400 && box.top > window.innerHeight - box.bottom));
    // A narrow field's calendar is wider than the field (min-w-72), so it opens leftwards near the right edge.
    const width = 18 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    setAlignRight(Boolean(box && box.left + width > window.innerWidth && box.right >= width));
    setOpen(true);
  }
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function pick(iso: string) {
    if (props.dayInfo?.(iso).off) return;
    setValue(iso);
    props.onChange?.(iso);
    close();
  }
  function onKey(e: React.KeyboardEvent) {
    // The year list moves and closes itself; Escape on its closed button still closes the calendar.
    const tag = (e.target as Element).tagName;
    if (tag === "OPTION" || (tag === "SELECT" && e.key !== "Escape")) return;
    const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    if (step) {
      e.preventDefault();
      setFocus(addDays(focus, step));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      setFocus(shiftMonth(focus, e.key === "PageUp" ? -1 : 1));
    } else if (e.key === "Escape") {
      // Closes the calendar, not the dialog it may sit in.
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  // Six weeks from the Sunday on or before the 1st of the focused month.
  const first = monthStart(focus);
  const gridStart = addDays(first, -toDate(first).getUTCDay());
  const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(gridStart, w * 7 + d)));

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={trigger}
        id={props.id}
        type="button"
        onClick={() => (open ? close() : show())}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        // Buttons don't take aria-invalid; the error is read through aria-describedby.
        aria-describedby={props.describedBy}
        className={`flex h-12 w-full items-center justify-between gap-2 rounded-md border bg-surface px-3 text-left text-sm tabular-nums hover:border-line-strong focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${props.invalid ? "border-danger" : open ? "border-link" : "border-line"} ${value ? "text-ink" : "text-placeholder"}`}
      >
        <span className="truncate">{value ? formatFieldDate(value) : "Choose a day"}</span>
        <CalendarMonth width={18} height={18} aria-hidden="true" className="shrink-0 text-slate" />
      </button>
      <input type="hidden" name={props.name} value={value} />

      {open ? (
        <div id={panel} role="dialog" aria-label="Choose a date" onKeyDown={onKey}
          className={`absolute z-10 w-full min-w-72 ${alignRight ? "right-0" : "left-0"} rounded-lg border border-hairline bg-surface p-3 shadow-float ${above ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}
        >
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setFocus(shiftMonth(focus, -1))} aria-label="Previous month" className="inline-flex size-10 items-center justify-center rounded-md text-slate hover:bg-copy-2 hover:text-ink">
              <ChevronLeft width={18} height={18} aria-hidden="true" />
            </button>
            {props.pickYear ? (
              <p className="flex items-center gap-1 text-sm font-medium text-ink">
                <span aria-live="polite">{MONTHS[Number(focus.slice(5, 7)) - 1]}</span>
                <select
                  aria-label="Year"
                  value={focus.slice(0, 4)}
                  onChange={(e) => setFocus(`${e.target.value}-${focus.slice(5, 7)}-01`)}
                  className="year-grid rounded-md bg-transparent px-2 py-1 tabular-nums hover:bg-copy-2"
                >
                  {Array.from({ length: 100 }, (_, i) => String(Number(props.today.slice(0, 4)) - i)).map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </p>
            ) : (
              <p aria-live="polite" className="text-sm font-medium text-ink">{formatMonthYear(focus)}</p>
            )}
            <button type="button" onClick={() => setFocus(shiftMonth(focus, 1))} aria-label="Next month" className="inline-flex size-10 items-center justify-center rounded-md text-slate hover:bg-copy-2 hover:text-ink">
              <ChevronRight width={18} height={18} aria-hidden="true" />
            </button>
          </div>
          <div ref={grid} role="grid" aria-label={formatMonthYear(focus)}>
            <div role="row" className="grid grid-cols-7">
              {WEEKDAYS.map((w) => (
                <span key={w} role="columnheader" aria-label={w} className="pb-1 text-center text-xs text-slate">{w.slice(0, 1)}</span>
              ))}
            </div>
            {weeks.map((week) => (
              <div key={week[0]} role="row" className="grid grid-cols-7 gap-0.5 pt-0.5">
                {week.map((iso) => {
                  const info = props.dayInfo?.(iso) ?? {};
                  const inMonth = iso.slice(0, 7) === focus.slice(0, 7);
                  const chosen = iso === value;
                  const shaded = props.shade && props.shade.start <= iso && iso <= props.shade.end;
                  const tone = chosen
                    ? "bg-navy-800 text-on-navy hover:bg-navy-600"
                    : info.cutoff
                      ? `${CUTOFF_TONE[info.cutoff].day} cursor-not-allowed`
                      : info.off
                        ? `${shaded ? "bg-active" : ""} cursor-not-allowed text-placeholder line-through`
                        : `${shaded ? "bg-active" : ""} ${inMonth ? "text-ink" : "text-slate"} hover:bg-copy-2`;
                  return (
                    <span key={iso} role="gridcell" aria-selected={chosen}>
                      <button
                        type="button"
                        data-day={iso}
                        tabIndex={iso === focus ? 0 : -1}
                        onClick={() => pick(iso)}
                        aria-disabled={info.off || undefined}
                        aria-label={`${formatLongDate(iso)}${info.note ? `, ${info.note}` : ""}`}
                        title={info.note}
                        className={`h-10 w-full rounded-md text-sm tabular-nums ${iso === props.today && !chosen ? "font-semibold underline underline-offset-4" : ""} ${tone}`}
                      >
                        {toDate(iso).getUTCDate()}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          {props.legend?.length ? (
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-rule pt-2 text-xs text-slate">
              {props.legend.map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <i className={`size-2.5 rounded-sm ring-1 ring-inset ${CUTOFF_TONE[t].dot}`} />
                  {CUTOFF_TONE[t].label}
                </span>
              ))}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
