"use client";

import { useEffect, useRef, useState } from "react";
import { LeftPanelClose } from "@material-symbols-svg/react/w300";
import { RAIL_COOKIE, RAIL_MODES, type RailMode } from "./rail";

function show(mode: RailMode) {
  document.cookie = `${RAIL_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`;
  document.querySelector<HTMLElement>("aside[data-mode]")!.dataset.mode = mode;
}

function place(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.bottom + 8 };
}

// The button beside the brand: opens "Sidebar control" with Expanded, Collapsed and
// Expand on hover. The choice sets data-mode on the aside at once and is kept in a cookie.
export function SidebarControl({ saved }: { saved: RailMode }) {
  const [mode, setMode] = useState(saved);
  // Where the menu sits, or null while closed. Fixed to the screen: the rail clips
  // anything wider than itself, and on a closed rail that is 64px.
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const open = at !== null;
  const setOpen = (o: boolean) => setAt(o ? place(wrapper.current!) : null);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function choose(next: RailMode) {
    setMode(next);
    setOpen(false);
    show(next);
  }

  return (
    <div
      ref={wrapper}
      // The mobile sheet is always open, so the control only shows on lg.
      className="relative hidden lg:block"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label="Sidebar control"
        title="Sidebar control"
        aria-expanded={open}
        className="grid size-8 place-items-center rounded-lg text-slate transition-colors hover:bg-active hover:text-ink aria-expanded:bg-active aria-expanded:text-ink"
      >
        <LeftPanelClose width={16} height={16} aria-hidden="true" />
      </button>
      {at ? (
        <div
          role="menu"
          aria-label="Sidebar control"
          style={at}
          // Rail navy, see-through and blurred, so the page behind shows faintly.
          className="fixed z-40 w-44 rounded-lg border border-hairline bg-rail/70 p-1 shadow-float backdrop-blur-md"
        >
          <p className="mb-1 border-b border-hairline px-2 pt-1 pb-1.5 text-[11px] font-medium text-slate">Sidebar control</p>
          {RAIL_MODES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={mode === value}
              onClick={() => choose(value)}
              className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-xs font-medium text-ink transition-colors hover:bg-active aria-checked:bg-surface"
            >
              <span aria-hidden="true" className="grid size-3.5 shrink-0 place-items-center rounded-full border border-slate">
                {mode === value ? <span className="size-1.5 rounded-full bg-ink" /> : null}
              </span>
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
