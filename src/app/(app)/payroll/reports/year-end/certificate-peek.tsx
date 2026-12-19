"use client";

import { type ComponentProps, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Close, Description, Download } from "@material-symbols-svg/react/w300";
import { DataTable, type Row } from "@/components/data-table";
import { btnOutline, btnOutlineNavy } from "@/components/ui";
import { formatPeso, peso } from "@/lib/money";
import { opensPeek } from "@/lib/payslip-peek";

type Table = Omit<ComponentProps<typeof DataTable>, "selected" | "onLinkClick" | "onShown">;

// One employee's figures, label left, amount right; a zero shows as a dash.
function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const zero = peso(value).isZero();
  return (
    <div className={`flex justify-between gap-4 border-b border-rule py-2 tabular-nums ${strong ? "font-semibold" : ""}`}>
      <dt>{label}</dt>
      <dd className={zero ? "text-slate" : ""}>{zero ? "—" : formatPeso(value)}</dd>
    </div>
  );
}

// The BIR 2316 table with the certificate peek (PAY-21): a plain click on a
// name opens that employee's certificate beside the table, which gets narrower
// to make room. The open employee is ?employee=<id> in the address.
export function CertificateReview({ table, year, canExport }: { table: Table; year: number; canExport: boolean }) {
  const open = useSearchParams().get("employee");
  // Under 1280px there's no peek: beside it the table wouldn't fit its card. The name opens the last payslip.
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(min-width: 1280px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const byId = useMemo(() => new Map(table.rows.map((r) => [String(r[table.rowKey]), r])), [table.rows, table.rowKey]);
  const [shown, setShown] = useState<string[] | null>(null);
  const r: Row | undefined = open && wide ? byId.get(open) : undefined;
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastOpen = useRef<string | null>(null);
  const titleId = useId();

  const show = useCallback((id: string | null) => {
    const p = new URLSearchParams(location.search);
    if (id) p.set("employee", id);
    else p.delete("employee");
    history.replaceState(null, "", p.size ? `?${p}` : location.pathname);
  }, []);

  const onLinkClick = useCallback(
    (id: string, e: React.MouseEvent) => {
      if (!wide || !opensPeek(e, window.innerWidth)) return;
      e.preventDefault();
      show(id);
    },
    [show, wide],
  );

  // A stale link, or a search that hides the open employee: no peek.
  useEffect(() => {
    if (open && (!byId.has(open) || (shown && !shown.includes(open)))) show(null);
  }, [open, byId, shown, show]);

  // Focus moves into the peek when it opens and back to the row's name when it closes.
  useEffect(() => {
    if (r && open) {
      if (lastOpen.current !== open) heading.current?.focus();
    } else if (lastOpen.current) {
      root.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(lastOpen.current)}"] a`)?.focus();
    }
    lastOpen.current = r ? open : null;
  }, [r, open]);

  // Escape closes, but not while typing or in an open dialog.
  useEffect(() => {
    if (!r) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || (e.target as HTMLElement).closest("input, select, textarea, [contenteditable], dialog[open]")) return;
      show(null);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [r, show]);

  return (
    <div ref={root} className="flex items-start gap-6">
      <div className="min-w-0 flex-1">
        <DataTable {...table} selected={r ? open : null} onLinkClick={onLinkClick} onShown={setShown} />
      </div>
      {r && open ? (
        <aside
          aria-labelledby={titleId}
          className="sticky top-3 flex max-h-[calc(100vh-1.5rem)] w-100 shrink-0 flex-col overflow-y-auto rounded-lg border border-hairline bg-surface shadow-float"
        >
          <div key={open} className="flex flex-col gap-5 p-5 animate-peek-fade motion-reduce:animate-none">
            <div className="flex items-start gap-3">
              <div className="mr-auto min-w-0">
                {/* Focus lands here so a keyboard or screen reader starts in the peek; not a control, so no ring. */}
                <h2 id={titleId} ref={heading} tabIndex={-1} style={{ outline: "none" }} className="text-lg font-bold text-ink">
                  <span className="sr-only">Certificate of Compensation: </span>
                  {String(r.name)}
                </h2>
                <p className="mt-1 text-sm text-slate tabular-nums">
                  {r.tin ? `TIN ${r.tin}` : <span className="text-notice-ink">No TIN yet</span>} · {year}
                </p>
              </div>
              <button
                type="button"
                onClick={() => show(null)}
                aria-label="Close certificate"
                aria-keyshortcuts="Escape"
                title="Close (Esc)"
                className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-slate transition-colors hover:bg-copy-2 hover:text-ink"
              >
                <Close width={18} height={18} aria-hidden="true" />
              </button>
            </div>

            <section>
              <h3 className="text-xs font-medium text-slate">This employer</h3>
              <dl>
                <Line label="Pay earned" value={r.gross as string} />
                <Line label="13th month" value={r.thirteenth as string} />
                <Line label="SSS, PhilHealth, Pag-IBIG" value={r.contributions as string} />
                <Line label="Adjustments and others" value={r.adjustments as string} />
                <Line label="Taxable" value={r.taxable as string} strong />
                <Line label="Tax withheld" value={r.withheld as string} />
              </dl>
            </section>

            {/* PAY-23: entered on the employee page; listed on their own, not added in (PAY-21). */}
            {r.previous ? (
              <section>
                <h3 className="text-xs font-medium text-slate">Previous employer</h3>
                <dl>
                  <Line label="Taxable" value={r.previousTaxable as string} />
                  <Line label="Tax withheld" value={r.previousWithheld as string} />
                </dl>
              </section>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {canExport ? (
                <a href={`/payroll/reports/certificates/form?year=${year}&employee=${open}`} download className={btnOutlineNavy}>
                  <Download width={16} height={16} aria-hidden="true" />
                  Download this 2316
                </a>
              ) : null}
              <Link href={String(r.href)} className={btnOutline}>
                <Description width={16} height={16} aria-hidden="true" />
                Last payslip
              </Link>
            </div>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
