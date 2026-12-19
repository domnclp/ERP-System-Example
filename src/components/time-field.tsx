"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Schedule } from "@material-symbols-svg/react/w300";
import { formatClock, parseClock } from "@/lib/dates";

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const HALVES = ["AM", "PM"] as const;

const parts = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return { hour: h % 12 || 12, minute: m, half: h < 12 ? "AM" : "PM" } as { hour: number; minute: number; half: "AM" | "PM" };
};
// Scrolls only the column, never the page (a page scroll closes the panel).
const centre = (b: HTMLElement | null | undefined) => {
  const col = b?.parentElement;
  if (b && col) col.scrollTop = b.offsetTop - col.clientHeight / 2 + b.offsetHeight / 2;
};
const join = (p: { hour: number; minute: number; half: "AM" | "PM" }) =>
  `${String((p.hour % 12) + (p.half === "PM" ? 12 : 0)).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;

// A time field with its own picker, floating under the field like the date
// picker (documentation/design/components.md, Time fields). It shows "8:16 AM", takes a
// typed time too, and hands back "HH:MM". An empty field opens on `openTo`
// (the work schedule's start or end), highlighted but not filled in.
export function TimeField(props: {
  id: string;
  value: string;
  onChange: (time: string) => void;
  openTo: string;
  disabled?: boolean;
  className?: string;
  /** An amber edge for a time that needs a look (an empty time on a Present day). */
  flag?: boolean;
  /** The id of an error shown outside the field, which marks it as wrong. */
  describedBy?: string;
  /** Read with the field, for example "Time in on Mon, Nov 9". */
  label: string;
}) {
  const [text, setText] = useState(props.value ? formatClock(props.value) : "");
  const [bad, setBad] = useState(false);
  // Where the panel floats, fixed to the window: the sheet's table scrolls
  // sideways, which would clip a panel hanging inside it.
  const [at, setAt] = useState<React.CSSProperties | null>(null);
  // A field that turns disabled (the day stops being Present) drops its panel.
  const open = at !== null && !props.disabled;
  const wrapper = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panel = useId();
  const error = useId();
  const shown = parts(props.value || props.openTo);

  // The value can change from outside (Cancel, Fill in), so the text follows it.
  const [seen, setSeen] = useState(props.value);
  if (seen !== props.value) {
    setSeen(props.value);
    setText(props.value ? formatClock(props.value) : "");
    setBad(false);
  }

  // Opening scrolls each column to its highlighted choice and focuses the hour.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelectorAll<HTMLButtonElement>("[data-on]").forEach(centre);
    panelRef.current?.querySelector<HTMLButtonElement>("[data-col=hour][data-on]")?.focus({ preventScroll: true });
  }, [open]);

  // Where the field is now; null once it has scrolled out of sight.
  function place(): React.CSSProperties | null {
    const box = wrapper.current?.getBoundingClientRect();
    if (!box || box.bottom < 0 || box.top > window.innerHeight) return null;
    // Opens upwards when the panel (about 250px) wouldn't fit below the field.
    const up = window.innerHeight - box.bottom < 260 && box.top > window.innerHeight - box.bottom;
    return up ? { left: box.left, bottom: window.innerHeight - box.top + 6 } : { left: box.left, top: box.bottom + 6 };
  }

  // A click outside closes it; a scroll or resize moves it with the field.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setAt(null);
    };
    const follow = (e: Event) => {
      if (!panelRef.current?.contains(e.target as Node)) setAt(place());
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [open]);

  function show() {
    setAt(place());
  }

  function commit() {
    if (!text.trim()) {
      if (props.value) props.onChange("");
      return;
    }
    const time = parseClock(text);
    setBad(!time);
    if (time) {
      setText(formatClock(time));
      if (time !== props.value) props.onChange(time);
    }
  }
  function pick(change: Partial<ReturnType<typeof parts>>) {
    props.onChange(join({ ...shown, ...change }));
  }
  function close() {
    setAt(null);
    field.current?.focus();
  }
  // Up and down move within a column and pick; Enter or Escape closes.
  function onKey(e: React.KeyboardEvent) {
    const col = (e.target as HTMLElement).dataset.col;
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && col) {
      e.preventDefault();
      if (col === "hour") pick({ hour: ((shown.hour - 1 + step + 12) % 12) + 1 });
      if (col === "minute") pick({ minute: (shown.minute + step + 60) % 60 });
      if (col === "half") pick({ half: shown.half === "AM" ? "PM" : "AM" });
      requestAnimationFrame(() => {
        const on = panelRef.current?.querySelector<HTMLButtonElement>(`[data-col=${col}][data-on]`);
        on?.focus({ preventScroll: true });
        centre(on);
      });
    } else if (e.key === "Escape" || e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  const item = (on: boolean) =>
    `block h-9 w-full shrink-0 rounded-md px-2 text-sm tabular-nums ${on ? (props.value ? "bg-navy-800 text-on-navy hover:bg-navy-600" : "bg-active text-ink ring-1 ring-inset ring-link") : "text-ink hover:bg-copy-2"}`;
  const column = (col: string, label: string, options: { key: string; text: string; on: boolean; pick: () => void }[]) => (
    <div role="listbox" aria-label={label} className="relative flex max-h-56 flex-col gap-0.5 overflow-y-auto overscroll-contain pr-0.5 [scrollbar-width:thin]">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="option"
          aria-selected={o.on}
          data-col={col}
          data-on={o.on || undefined}
          tabIndex={o.on ? 0 : -1}
          onClick={o.pick}
          className={item(o.on)}
        >
          {o.text}
        </button>
      ))}
    </div>
  );

  return (
    <div ref={wrapper} className={`relative ${props.className ?? ""}`}>
      <input
        ref={field}
        id={props.id}
        value={text}
        disabled={props.disabled}
        onChange={(e) => {
          setText(e.target.value);
          setBad(false);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            show();
          }
        }}
        aria-label={props.label}
        aria-invalid={bad || Boolean(props.describedBy) || undefined}
        aria-describedby={bad ? error : props.describedBy}
        placeholder={props.disabled ? "" : formatClock(props.openTo)}
        autoComplete="off"
        className={`h-10 w-full rounded-md border bg-surface pr-10 pl-2 text-base text-ink tabular-nums placeholder:text-placeholder focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link disabled:bg-mist disabled:text-slate ${bad || props.describedBy ? "border-danger" : open ? "border-link" : props.flag ? "border-notice-ink" : "border-line"}`}
      />
      <button
        type="button"
        disabled={props.disabled}
        onClick={() => (open ? close() : show())}
        aria-label={`Choose ${props.label[0]!.toLowerCase()}${props.label.slice(1)}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center rounded-r-md text-slate hover:text-ink disabled:text-placeholder"
      >
        <Schedule width={18} height={18} aria-hidden="true" />
      </button>
      {bad ? <p id={error} role="alert" className="mt-1 text-xs text-danger">Type a time like 8:16 AM.</p> : null}

      {open ? (
        <div
          ref={panelRef}
          id={panel}
          role="dialog"
          aria-label={props.label}
          onKeyDown={onKey}
          style={at}
          className="fixed z-30 grid w-60 grid-cols-3 gap-1 rounded-lg border border-hairline bg-surface p-2 shadow-float"
        >
          {column("hour", "Hour", HOURS.map((h) => ({ key: String(h), text: String(h), on: h === shown.hour, pick: () => pick({ hour: h }) })))}
          {column("minute", "Minute", MINUTES.map((m) => ({ key: String(m), text: String(m).padStart(2, "0"), on: m === shown.minute, pick: () => pick({ minute: m }) })))}
          {column("half", "AM or PM", HALVES.map((x) => ({ key: x, text: x, on: x === shown.half, pick: () => pick({ half: x }) })))}
        </div>
      ) : null}
    </div>
  );
}
