"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Description, TableRows } from "@material-symbols-svg/react/w300";
import { menuItem } from "@/components/ui";
import { EXPORT_MENU, type MenuStep } from "@/lib/exports";

// The Export menu's items in steps (PAY-10; Super Admin, 2026-11-10): a choice
// with more choices replaces the list with them under a back row, and the
// last one downloads. Put inside a Menu, it starts from the top each time the
// menu opens. Step buttons carry data-step so the Menu stays open for them.
// A file downloads from base/file plus the query; the 13th-month report passes its own menu.
export function ExportSteps({ base, query = "", menu = EXPORT_MENU, draft }: { base: string; query?: string; menu?: MenuStep[]; draft: boolean }) {
  const [path, setPath] = useState<MenuStep[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const here = path.at(-1);
  const choices = here?.next?.choices ?? menu;

  // Keyboard focus follows the step, so arrows and Enter carry on from it.
  useEffect(() => {
    if (path.length) list.current?.querySelector<HTMLElement>("a, button")?.focus();
  }, [path]);

  return (
    <div ref={list}>
      {here ? (
        <button type="button" data-step onClick={() => setPath(path.slice(0, -1))} className={`${menuItem} w-full font-medium`}>
          <ChevronLeft width={16} height={16} aria-hidden="true" className="text-slate" />
          {here.next!.title}
          <span className="sr-only">, back</span>
        </button>
      ) : null}
      {choices.map((c) => {
        const Icon = c.pdf ? Description : TableRows;
        return c.file ? (
          <a key={c.label} href={`${base}/${c.file}${query}`} download className={menuItem}>
            <Icon width={16} height={16} aria-hidden="true" className="text-slate" />
            {c.label}
          </a>
        ) : (
          <button key={c.label} type="button" data-step onClick={() => setPath([...path, c])} className={`${menuItem} w-full`}>
            <Icon width={16} height={16} aria-hidden="true" className="text-slate" />
            <span className="flex-1 text-left">{c.label}</span>
            <ChevronRight width={16} height={16} aria-hidden="true" className="text-slate" />
          </button>
        );
      })}
      {draft ? <p className="px-2.5 pt-1.5 pb-1 text-xs text-slate italic">Note: exports are marked as draft until approved.</p> : null}
    </div>
  );
}
