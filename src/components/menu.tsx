"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { KeyboardArrowDown } from "@material-symbols-svg/react/w300";
import { btnSecondary } from "./ui";

// A secondary button that opens a short list of actions floating under it
// (documentation/design/components.md, Menus). Choosing an item, clicking outside or
// Escape closes it. Items use `menuItem` from ./ui; a button marked data-step
// keeps it open (ExportSteps).
// `name` is the button's accessible name where many Menus share a screen (table rows).
export function Menu({ label, name, icon, buttonClass, children }: { label: string; name?: string; icon?: React.ReactNode; buttonClass?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  // The list hangs from the button's right edge; on a phone that can run off
  // the left of the screen, so nudge it back inside the 16px gutter.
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
      <button ref={button} type="button" onClick={() => setOpen(!open)} aria-label={name} aria-expanded={open} aria-controls={open ? list : undefined} className={buttonClass ?? btnSecondary}>
        {icon}
        {label}
        <KeyboardArrowDown width={16} height={16} aria-hidden="true" className={`${buttonClass ? "" : "text-slate"} transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div
          ref={panel}
          id={list}
          onClick={(e) => {
            // A data-step button moves to more choices, so the menu stays open.
            if ((e.target as HTMLElement).closest("a, button:not(:disabled):not([data-step])")) setOpen(false);
          }}
          className="absolute right-0 z-20 mt-1.5 min-w-60 rounded-lg border border-hairline bg-surface p-1.5 shadow-float"
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
