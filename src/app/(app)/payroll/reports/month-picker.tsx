"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, KeyboardArrowDown } from "@material-symbols-svg/react/w300";
import { btnOutline } from "@/components/ui";
import { formatShortMonth } from "@/lib/dates";

const step = "grid size-8 place-items-center rounded-md text-slate hover:bg-copy-2 hover:text-ink disabled:text-faint disabled:hover:bg-transparent";
const cell = "flex h-9 items-center justify-center rounded-md text-sm";
const short = (year: number, m: number) => formatShortMonth(`${year}-${String(m).padStart(2, "0")}-01`);

// The reports' month picker (design/reports.md): a button naming the
// month ("Nov 2026") that opens the year with arrows and a 4 × 3 grid of
// months. Months after the latest one with an approved cutoff can't be picked.
// Picking a month loads it. Clicking outside or Escape closes it, like Menu.
export function MonthPicker({ path, current, latest, firstYear, keep, note }: { path: string; current: string; latest: string; firstYear: number; keep: string; note: string }) {
  const year = Number(current.slice(0, 4));
  const lastYear = Number(latest.slice(0, 4));
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(year);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !wrapper.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  // As in Menu: keep the panel inside the 16px gutter on a phone.
  useLayoutEffect(() => {
    const left = panel.current?.getBoundingClientRect().left;
    if (left !== undefined && left < 16) panel.current!.style.translate = `${16 - left}px`;
  }, [open]);

  return (
    <div
      ref={wrapper}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        onClick={() => {
          setShown(year);
          setOpen(!open);
        }}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={`${btnOutline} min-w-25 justify-between tabular-nums`}
      >
        <span className="sr-only">Choose a month: </span>
        {short(year, Number(current.slice(5, 7)))} {year}
        <KeyboardArrowDown width={16} height={16} aria-hidden="true" className={`text-slate transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div ref={panel} id={id} role="group" aria-label="Choose a month" className="absolute right-0 z-30 mt-1.5 w-[18.25rem] max-w-[calc(100vw-2rem)] rounded-lg border border-hairline bg-surface p-3 shadow-float">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => setShown(shown - 1)} disabled={shown <= firstYear} aria-label={`Earlier year, ${shown - 1}`} className={step}>
              <ChevronLeft width={16} height={16} aria-hidden="true" />
            </button>
            <p className="text-sm font-semibold text-ink tabular-nums">{shown}</p>
            <button type="button" onClick={() => setShown(shown + 1)} disabled={shown >= lastYear} aria-label={`Later year, ${shown + 1}`} className={step}>
              <ChevronRight width={16} height={16} aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {Array.from({ length: 12 }, (_, i) => {
              const month = `${shown}-${String(i + 1).padStart(2, "0")}`;
              const label = short(shown, i + 1);
              if (month > latest) {
                return (
                  <span key={month} aria-disabled="true" className={`${cell} text-faint`}>
                    {label}
                  </span>
                );
              }
              const on = month === current;
              return (
                <Link
                  key={month}
                  href={`${path}?month=${month}${keep}`}
                  aria-current={on ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`${cell} ${on ? "bg-navy-800 font-medium text-on-navy" : "text-ink hover:bg-copy-2"}`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
          <p className="mt-3 border-t border-hairline pt-2.5 text-xs text-slate">{note}</p>
        </div>
      ) : null}
    </div>
  );
}
