"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, KeyboardArrowDown } from "@material-symbols-svg/react/w300";
import { Status, type StatusTone } from "@/components/status";
import { formatMonthYear } from "@/lib/dates";

export type CutoffOption = { id: string; label: string; when: "past" | "current" | "upcoming"; start: string };

const TONE: Record<CutoffOption["when"], StatusTone> = { past: "grey", current: "navy", upcoming: "green" };
const WHEN = { past: "Past", current: "Current", upcoming: "Upcoming" };

// The cutoff list of CutoffSwitcher (documentation/design/payroll.md, Switcher row): a button
// that opens a floating list of cutoffs under month headings, the chosen one ticked, the
// current and upcoming ones marked. ↑ and ↓ move through the rows, Escape closes. `joined`
// is the payslip page's control, where the button sits between two arrows and the list opens
// toward the left so it stays on screen.
export function CutoffSelect({ current, options, joined, go }: { current: string; options: CutoffOption[]; joined: boolean; go: (o: CutoffOption) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const now = options.find((o) => o.id === current);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    // Land on the chosen row as the list opens.
    const chosen = wrap.current?.querySelector<HTMLElement>("[aria-selected=true]");
    chosen?.scrollIntoView({ block: "center" });
    chosen?.focus();
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const months = new Map<string, CutoffOption[]>();
  for (const o of options) months.set(o.start.slice(0, 7), [...(months.get(o.start.slice(0, 7)) ?? []), o]);

  const trigger = joined
    ? "h-full pr-2.5 pl-3 text-sm font-medium text-ink hover:bg-copy-2"
    : "h-8 rounded-md border border-copy-edge bg-surface pr-2.5 pl-3 text-sm font-medium text-ink hover:bg-copy-2 max-md:h-11";

  return (
    <div
      ref={wrap}
      className="relative flex items-stretch"
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === "Escape") {
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          const rows = [...wrap.current!.querySelectorAll<HTMLElement>("[role=option]")];
          const at = rows.indexOf(document.activeElement as HTMLElement);
          e.preventDefault();
          rows[(Math.max(at, 0) + (at < 0 ? 0 : e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length]?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={`inline-flex items-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-link ${trigger}`}
      >
        <span className="sr-only">Choose a cutoff: </span>
        {now?.label}
        {now && now.when !== "past" ? <span className="text-xs font-normal text-slate">{WHEN[now.when]}</span> : null}
        <KeyboardArrowDown width={14} height={14} aria-hidden="true" className={`text-slate transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <ul
          id={id}
          role="listbox"
          aria-label="Cutoffs"
          className={`absolute top-full z-30 mt-1.5 max-h-80 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-hairline bg-surface p-1.5 shadow-float ${joined ? "right-0" : "left-0"}`}
        >
          {[...months].map(([month, list]) => (
            <li key={month} role="presentation" className="[&:not(:first-child)]:mt-1">
              <p className="sticky top-0 bg-surface px-2.5 pt-2 pb-1 text-xs font-medium text-slate">{formatMonthYear(`${month}-01`)}</p>
              <ul role="group" aria-label={formatMonthYear(`${month}-01`)}>
                {list.map((o) => (
                  <li key={o.id} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={o.id === current}
                      onClick={() => {
                        setOpen(false);
                        go(o);
                      }}
                      className={`flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm text-ink hover:bg-copy-2 focus-visible:bg-copy-2 focus-visible:outline-none max-md:h-11 ${o.id === current ? "bg-mist font-medium" : ""}`}
                    >
                      <span className="flex-1">{o.label}</span>
                      {o.when !== "past" ? <Status tone={TONE[o.when]}>{WHEN[o.when]}</Status> : null}
                      <Check width={16} height={16} aria-hidden="true" className={o.id === current ? "text-link" : "opacity-0"} />
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
