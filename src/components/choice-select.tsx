"use client";

import { useEffect, useRef, useState } from "react";
import { Check, KeyboardArrowDown } from "@material-symbols-svg/react/w300";

// ChoiceSelect inside a form: keeps its own value and posts it as `name`.
export function ChoiceField({ name, defaultValue = "", onChange, ...props }: Omit<React.ComponentProps<typeof ChoiceSelect>, "value" | "onChange"> & {
  name: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(defaultValue);
  return (
    <>
      <input type="hidden" name={name} value={value} disabled={props.disabled} />
      <ChoiceSelect {...props} value={value} onChange={(v) => { setValue(v); onChange?.(v); }} />
    </>
  );
}

export type Choice ={ value: string; label: string; hint?: string; tone?: string; /** Why it can't be picked. */ off?: string };

// A select that opens a floating list in the look of the cutoff picker
// (design/components.md › Choice list): each choice with a short line under it,
// the chosen one ticked. ↑ and ↓ move, Enter picks, Escape closes. The list is
// fixed to the window so a scrolling table can't clip it, and opens upward when
// there's no room below. It closes when the page scrolls.
export function ChoiceSelect({ id, label, value, choices, onChange, disabled, flag, placeholder, describedBy, compact, search, icon, tone = "", className = "" }: {
  id: string;
  /** The button's name, such as "Attendance on Nov 18". */
  label: string;
  value: string;
  choices: Choice[];
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Give the button the amber edge of a field to fix. */
  flag?: boolean;
  /** Shown in slate while nothing is chosen. */
  placeholder?: string;
  describedBy?: string;
  /** 32px and 14px, for a field inside a table row. */
  compact?: boolean;
  /** A search box above the list, for long lists such as employees. */
  search?: boolean;
  /** A 16px icon before the label, such as on Receive Items. */
  icon?: React.ReactNode;
  /** Text colour of the chosen label, such as the attendance's meaning. */
  tone?: string;
  className?: string;
}) {
  const [at, setAt] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const [query, setQuery] = useState("");
  const shown = query ? choices.filter((c) => c.label.toLowerCase().includes(query.trim().toLowerCase())) : choices;
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const chosen = choices.find((c) => c.value === value);
  const close = (focus: boolean) => {
    setAt(null);
    setQuery("");
    if (focus) button.current?.focus();
  };

  const open = () => {
    const r = button.current!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    // Room for every row, capped by the list's own max height.
    const room = Math.min(choices.length * 52 + 14, 320) + (search ? 48 : 0);
    setAt(below >= room || below >= r.top ? { left: r.left, top: r.bottom + 6 } : { left: r.left, bottom: window.innerHeight - r.top + 6 });
  };

  useEffect(() => {
    if (!at) return;
    const outside = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && close(false);
    // Scrolling the list itself keeps it open.
    // A resize's target is the window, which isn't a Node, so it always closes.
    const moved = (e: Event) => !(e.target instanceof Node && wrap.current?.contains(e.target)) && close(false);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", moved, true);
    window.addEventListener("resize", moved);
    // Land on the search box, or the chosen row, or the first, as the list opens.
    (wrap.current?.querySelector<HTMLElement>("input[type=search]") ?? wrap.current?.querySelector<HTMLElement>("[aria-selected=true]") ?? wrap.current?.querySelector<HTMLElement>("[role=option]"))?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", moved);
    };
  }, [at]);

  return (
    <div
      ref={wrap}
      className="relative"
      onKeyDown={(e) => {
        if (!at) {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            open();
          }
          return;
        }
        if (e.key === "Escape" || e.key === "Tab") {
          if (e.key === "Escape") e.preventDefault();
          e.stopPropagation();
          close(e.key === "Escape");
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          const rows = [...wrap.current!.querySelectorAll<HTMLElement>("[role=option]")];
          const i = rows.indexOf(document.activeElement as HTMLElement);
          e.preventDefault();
          rows[(Math.max(i, 0) + (i < 0 ? 0 : e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length]?.focus();
        }
      }}
    >
      <button
        ref={button}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => (at ? close(false) : open())}
        aria-haspopup="listbox"
        aria-expanded={Boolean(at)}
        aria-controls={at ? `${id}-list` : undefined}
        aria-label={`${label}: ${chosen?.label ?? "nothing chosen"}`}
        aria-describedby={describedBy}
        className={`flex w-full items-center gap-2 rounded-md border bg-surface pr-2.5 pl-3 text-left text-ink ${compact ? "h-8 text-sm" : "h-10 text-base"} transition-colors hover:bg-copy-2 focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link disabled:bg-mist disabled:text-slate ${flag ? "border-notice-ink" : "border-line"} ${className}`}
      >
        {icon ? <span aria-hidden="true" className="shrink-0 text-slate">{icon}</span> : null}
        <span className={`flex-1 truncate ${chosen ? tone || chosen.tone || "" : "text-slate"}`}>{chosen?.label ?? placeholder}</span>
        <KeyboardArrowDown width={16} height={16} aria-hidden="true" className={`shrink-0 text-ink transition-transform ${at ? "rotate-180" : ""}`} />
      </button>
      {at ? (
        <div
          style={{ left: at.left, top: at.top, bottom: at.bottom }}
          className="fixed z-30 w-64 max-w-[calc(100vw-2rem)] rounded-lg border border-hairline bg-surface p-1.5 whitespace-normal shadow-float"
        >
        {search ? (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              // Enter picks the first match instead of sending the form.
              e.preventDefault();
              const first = shown.find((c) => !c.off);
              if (first) { onChange(first.value); close(true); }
            }}
            aria-label={`Search ${label}`}
            aria-controls={`${id}-list`}
            placeholder="Search…"
            autoComplete="off"
            className="mb-1.5 h-9 w-full rounded-md border border-line bg-surface px-2.5 text-sm text-ink focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link"
          />
        ) : null}
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className="max-h-80 overflow-y-auto"
        >
          {shown.length ? null : <li role="presentation" className="px-2.5 py-1.5 text-sm text-slate">No matches</li>}
          {shown.map((c) => (
            <li key={c.value} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={c.value === value}
                aria-disabled={Boolean(c.off)}
                onClick={() => {
                  if (c.off) return;
                  onChange(c.value);
                  close(true);
                }}
                className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-copy-2 focus-visible:bg-copy-2 focus-visible:outline-none max-md:py-2.5 aria-disabled:cursor-default aria-disabled:hover:bg-transparent ${c.value === value ? "bg-mist" : ""}`}
              >
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm ${c.off ? "text-slate" : c.tone ?? "text-ink"} ${c.value === value ? "font-medium" : ""}`}>{c.label}</span>
                  {c.off || c.hint ? <span title={c.off ?? c.hint} className="line-clamp-2 text-xs text-slate">{c.off ?? c.hint}</span> : null}
                </span>
                <Check width={16} height={16} aria-hidden="true" className={`shrink-0 ${c.value === value ? "text-link" : "opacity-0"}`} />
              </button>
            </li>
          ))}
        </ul>
        </div>
      ) : null}
    </div>
  );
}
