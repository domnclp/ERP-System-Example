"use client";

import { type ComponentProps, useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarMonth, Close, Download, KeyboardArrowDown, KeyboardArrowUp, OpenInNew } from "@material-symbols-svg/react/w300";
import { FlaggedTable } from "@/components/flagged-table";
import { PayslipBody, PayslipNotices } from "@/components/payslip-sheet";
import type { PayslipSheet } from "@/lib/payslip-sheet";
import { opensPeek, stepTo } from "@/lib/payslip-peek";

// The header's ↑, ↓ and ✕: 44px squares with an 18px slate icon, like a
// dialog's close button.
const iconButton =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-md text-slate transition-colors hover:bg-copy-2 hover:text-ink disabled:opacity-60 disabled:hover:bg-transparent disabled:hover:text-slate";

// The footer's links: the same squares, outlined like btnOutline.
const footButton = `${iconButton} border border-copy-edge bg-surface`;

type Table = Omit<ComponentProps<typeof FlaggedTable>, "selected" | "onLinkClick" | "onShown">;

// The payroll register with the payslip peek (DES-11): a plain click on a name
// opens that payslip, read-only, beside the register, which gets narrower to
// make room. The open payslip is ?payslip=<employee id> in the address.
export function PayslipReview({
  table,
  cutoffId,
  sheets,
  canExport,
}: {
  table: Table;
  cutoffId: string;
  /** Employee id → their name and payslip, already formatted on the server. */
  sheets: Record<string, { name: string; sheet: PayslipSheet }>;
  canExport: boolean;
}) {
  const open = useSearchParams().get("payslip");
  // Under 1024px there's no peek, even with ?payslip= in a shared link.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(min-width: 1024px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const entry = open && wide ? sheets[open] : undefined;
  // The register's shown rows, in order; null until it reports them.
  const [shown, setShown] = useState<string[] | null>(null);
  const pushed = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastOpen = useRef<string | null>(null);
  // Unique: Next keeps the cutoff page left behind in the DOM, hidden.
  const titleId = useId();

  // Opening adds a history entry, so Back closes the peek. Moving to another
  // employee replaces it, so Back doesn't step through everyone. Null state,
  // as the Next.js docs show, so useSearchParams follows. Closing goes back to
  // the entry before, unless `replace`: the page closed it, and going back
  // would undo what the admin just did (such as Show them).
  const show = useCallback((id: string | null, { replace = false } = {}) => {
    const p = new URLSearchParams(location.search);
    const had = p.has("payslip");
    if (id) p.set("payslip", id);
    else p.delete("payslip");
    const url = p.size ? `?${p}` : location.pathname;
    if (id && !had) {
      history.pushState(null, "", url);
      pushed.current = true;
    } else if (!id && pushed.current && !replace) {
      pushed.current = false;
      history.back();
    } else {
      if (!id) pushed.current = false;
      history.replaceState(null, "", url);
    }
  }, []);

  // What the panel draws: the open payslip, or the one it's sliding out with.
  // `leaving` is worked out while rendering, from the last render's payslip, so
  // the panel never leaves the page for a frame before its exit plays.
  const current = entry && open ? { id: open, name: entry.name, sheet: entry.sheet } : null;
  const [prev, setPrev] = useState(current);
  const [leaving, setLeaving] = useState<typeof current>(null);
  // Set by a click that opens a closed peek, so it slides in; a reload, a
  // shared link or another cutoff opens it in place.
  const [entering, setEntering] = useState(false);
  if (current?.id !== prev?.id || current?.sheet !== prev?.sheet) {
    setPrev(current);
    setLeaving(!current && prev && !matchMedia("(prefers-reduced-motion: reduce)").matches ? prev : null);
  }
  const view = current ?? leaving;

  const onLinkClick = useCallback(
    (id: string, e: React.MouseEvent) => {
      if (!opensPeek(e, window.innerWidth)) return;
      e.preventDefault();
      if (!new URLSearchParams(location.search).has("payslip")) setEntering(true);
      show(id);
    },
    [show],
  );

  // A stale link, another cutoff without this employee, or a search or filter
  // that hides them: no peek.
  useEffect(() => {
    if (open && (!sheets[open] || (shown && !shown.includes(open)))) show(null, { replace: true });
  }, [open, sheets, shown, show]);

  // Focus moves into the peek when it opens and back to the row when it
  // closes; the open row stays in view as the peek moves. Rows are found in
  // this register only, not the hidden page Next keeps.
  useEffect(() => {
    const row = (id: string) => root.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
    if (entry && open) {
      if (!lastOpen.current) heading.current?.focus();
      // Keep the window's sideways scroll: scrollIntoView also shifts it, which pushes the sticky sidebar off-screen.
      const x = scrollX;
      row(open)?.scrollIntoView({ block: "nearest" });
      scrollTo({ left: x, behavior: "instant" });
    } else if (lastOpen.current) row(lastOpen.current)?.querySelector("a")?.focus();
    lastOpen.current = entry ? open : null;
  }, [entry, open]);

  const step = useCallback((dir: 1 | -1) => open && shown && show(stepTo(shown, open, dir)), [open, shown, show]);

  // ↑ and ↓ step, Escape closes: only with the peek open, and not while
  // typing, in a select, in an open dialog, or with a modifier held.
  useEffect(() => {
    if (!entry) return;
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input, select, textarea, [contenteditable], dialog[open]")) return;
      if (e.key === "Escape") show(null);
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        step(e.key === "ArrowDown" ? 1 : -1);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [entry, step, show]);

  const at = open && shown ? shown.indexOf(open) : -1;
  const pdfLabel = view?.sheet.heading ? "Final payslip PDF" : "Payslip PDF";

  return (
    <div ref={root}>
      <div className="unscaled">
        <FlaggedTable {...table} selected={entry ? open : null} onLinkClick={onLinkClick} onShown={setShown} />
      </div>
      {view ? (
        // Dims the page behind the peek. A click anywhere on it closes the peek
        // (Super Admin, 2026-12-15); Escape is the keyboard way. While leaving, clicks pass through.
        <div
          aria-hidden="true"
          onClick={() => show(null)}
          className={`fixed inset-0 z-30 bg-backdrop motion-reduce:animate-none ${
            !current ? "pointer-events-none animate-dim-out" : entering ? "animate-dim-in" : ""
          }`}
        />
      ) : null}
      {view ? (
        // A card floating over the page, 12px in from the window's edges (Super Admin,
        // 2026-10-30): the page keeps its width. It slides in when a click opens it and
        // back out when it closes; while leaving it takes no input.
        <aside
          aria-labelledby={titleId}
          inert={!current}
          onAnimationEnd={(e) => {
            if (e.target !== e.currentTarget) return;
            setEntering(false);
            if (!current) setLeaving(null);
          }}
          className={`fixed top-3 right-3 bottom-3 z-30 flex w-[26.25rem] flex-col overflow-hidden rounded-lg border border-hairline bg-surface shadow-float motion-reduce:animate-none ${
            !current ? "animate-peek-out" : entering ? "animate-peek-in" : ""
          }`}
        >
          <div className="flex h-16 shrink-0 items-center gap-0.5 border-b border-hairline pr-2 pl-5">
            {/* Focus lands here so a keyboard or screen reader starts in the peek; it isn't
                a control, so it takes no ring (inline, as the global :focus-visible ring
                outranks a utility class). */}
            <h2 id={titleId} ref={heading} tabIndex={-1} style={{ outline: "none" }} className="mr-auto min-w-0 truncate text-xl font-bold text-ink">
              <span className="sr-only">Payslip: </span>
              {view.name}
            </h2>
            <button type="button" onClick={() => step(-1)} disabled={at <= 0} aria-label="Previous employee" aria-keyshortcuts="ArrowUp" title="Previous employee (↑)" className={iconButton}>
              <KeyboardArrowUp width={18} height={18} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => step(1)} disabled={at < 0 || at >= shown!.length - 1} aria-label="Next employee" aria-keyshortcuts="ArrowDown" title="Next employee (↓)" className={iconButton}>
              <KeyboardArrowDown width={18} height={18} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => show(null)} aria-label="Close payslip" aria-keyshortcuts="Escape" title="Close (Esc)" className={iconButton}>
              <Close width={18} height={18} aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 pt-4 pb-6">
            {/* Keyed by employee, so stepping fades the new payslip over; the scroll
                box stays, so the same line stays in view from one employee to the next. */}
            <div key={view.id} className="animate-peek-fade motion-reduce:animate-none">
              <PayslipNotices notices={view.sheet.notices} />
              <PayslipBody sheet={view.sheet} heading="h3" />
            </div>
          </div>

          {/* Icon-only (Super Admin, 2026-12-15); the name is the label and the tooltip. */}
          <div className="flex shrink-0 gap-3 border-t border-hairline px-5 py-3">
            <Link href={`/payroll/cutoffs/${cutoffId}/payslips/${view.id}`} target="_blank" rel="noopener" aria-label="Open full page" title="Open full page" className={footButton}>
              <OpenInNew width={18} height={18} aria-hidden="true" />
            </Link>
            <Link href={`/attendance/cutoffs/${cutoffId}/employees/${view.id}`} aria-label="Attendance sheet" title="Attendance sheet" className={footButton}>
              <CalendarMonth width={18} height={18} aria-hidden="true" />
            </Link>
            {canExport ? (
              <a href={`/payroll/cutoffs/${cutoffId}/payslips/${view.id}/pdf`} target="_blank" rel="noopener" aria-label={pdfLabel} title={pdfLabel} className={footButton}>
                <Download width={18} height={18} aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </aside>
      ) : null}
    </div>
  );
}
