"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "@material-symbols-svg/react/w300";
import { DateRangePicker, rangeLabel, type DateRange } from "@/components/date-range-picker";
import { Pager } from "@/components/data-table";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status } from "@/components/status";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { card, countChip, cardTd as td, cardTh as th, nameLink } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { findsMovement, movementDetails, showsKind, type MovementShow } from "@/lib/inventory";
import type { Movement } from "../data";

// The same number format as the stock card.
const amount = (q: string) => Number(q).toLocaleString("en-US");
const out = (quantity: string) => quantity.startsWith("-");
const PAGE = 25;
const step = "inline-grid size-10 place-items-center text-slate hover:bg-copy-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-link";

// prev and next: [YYYY-MM, "October 2026"].
type Month = { month: string; thisMonth: string; name: string; from: string; to: string; prev: [string, string]; next: [string, string] };

// INV-15: the filters, search and dates run in the browser over the month's lines, so nothing waits on the server.
// The month (or supplier), filter, search and dates stay in the address.
export function MovementList({ rows, tabs, initial, month, supplier, supplierId, today, sub }: {
  rows: Movement[];
  tabs: [MovementShow, string][];
  initial: { show: MovementShow; q: string; range: DateRange; page: number };
  // Null when opened from a supplier: all months, no switcher.
  month: Month | null;
  supplier: string | null;
  supplierId: string | null;
  today: string;
  sub?: React.ReactNode;
}) {
  const [show, setShow] = useState(initial.show);
  const [q, setQ] = useState(initial.q);
  const [range, setRange] = useState(initial.range);
  const [page, setPage] = useState(initial.page);
  const query = q.trim();

  const found = rows.filter((l) => (!range.start || (range.start <= l.movedOn && l.movedOn <= range.end)) && findsMovement(l, query));
  const shown = Object.fromEntries(tabs.map(([s]) => [s, found.filter((l) => showsKind(s, l.kind))])) as Record<MovementShow, Movement[]>;
  const list = shown[show];
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const current = Math.min(page, pages);
  const pageRows = list.slice((current - 1) * PAGE, current * PAGE);

  // This month, All movements, no search, no dates and page 1 are left out. A month link drops the dates and the page.
  const href = (m = month?.month, d = range, pg = current) => {
    const p = new URLSearchParams();
    if (supplierId) p.set("supplier", supplierId);
    else if (m && m !== month?.thisMonth) p.set("month", m);
    if (show !== "all") p.set("show", show);
    if (query) p.set("q", query);
    if (d.start) p.set("from", d.start);
    if (d.end) p.set("to", d.end);
    if (pg > 1) p.set("page", String(pg));
    return p.size ? `/inventory/movements?${p}` : "/inventory/movements";
  };
  const here = href();
  useEffect(() => history.replaceState(null, "", here), [here]);

  const scope = range.start ? (range.start === range.end ? `on ${formatDate(range.start)}` : `from ${rangeLabel(range)}`) : supplier ? `from ${supplier}` : `in ${month?.name}`;
  const field = "h-8 rounded-md bg-transparent text-sm text-ink hover:bg-copy-2 focus-visible:bg-copy-2 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link";

  return (
    <>
      <PageHeader title="Movements" sub={sub} actions={month ? (
        <div className="inline-flex h-11 items-center rounded-md border border-copy-edge bg-surface">
          <Link href={href(month.prev[0], { start: "", end: "" }, 1)} className={`${step} rounded-l-md`} aria-label={`Previous month, ${month.prev[1]}`}>
            <ChevronLeft width={16} height={16} aria-hidden="true" />
          </Link>
          <span className="px-1.5 text-sm font-medium text-ink tabular-nums">{month.name}</span>
          <Link href={href(month.next[0], { start: "", end: "" }, 1)} className={`${step} rounded-r-md`} aria-label={`Next month, ${month.next[1]}`}>
            <ChevronRight width={16} height={16} aria-hidden="true" />
          </Link>
        </div>
      ) : null} />

      <section aria-labelledby="movements" className={card}>
        <div className="flex flex-wrap items-center gap-1 border-b border-hairline py-3 pr-3 pl-5">
          <h2 id="movements" className="sr-only">Movements {scope}</h2>
          <div role="group" aria-label="Show" className="relative isolate mr-auto flex flex-wrap gap-1">
            {tabs.map(([s, label]) => (
              <button key={s} type="button" onClick={() => { setShow(s); setPage(1); }} aria-pressed={s === show}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${s === show ? "font-medium text-on-navy" : "text-slate hover:bg-copy-2 hover:text-ink"}`}>
                {label}
                <span className={countChip(shown[s].length, s === show)}>{shown[s].length}</span>
              </button>
            ))}
            <SlidingHighlight className="rounded-md bg-navy-800" />
          </div>
          {/* On phones the search and dates take their own line, under the filters. */}
          <div className="flex items-center gap-1 max-sm:order-last max-sm:basis-full">
            <label className="relative max-sm:flex-1">
              <span className="sr-only">Search movements</span>
              <Search width={15} height={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-slate" />
              <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} autoComplete="off" placeholder="Item, supplier, job order, proof or name…"
                className={`${field} w-72 pr-2 pl-7 placeholder:text-placeholder max-sm:w-full`} />
            </label>
            <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} today={today} min={month?.from} max={month?.to} />
          </div>
        </div>
        {list.length ? (
          <>
            <div className="overflow-x-auto">
              {/* Fixed widths, so the columns don't shift when the month or filter changes. */}
              <table className="w-full min-w-[72rem] table-fixed text-sm">
                <colgroup>
                  <col className="w-32" /><col className="w-40" /><col className="w-52" /><col className="w-32" />
                  <col /><col className="w-44" /><col className="w-24" />
                </colgroup>
                <thead>
                  <tr className="border-b border-hairline">
                    <th scope="col" className={th}>Date</th>
                    <th scope="col" className={th}>Kind</th>
                    <th scope="col" className={th}>Item</th>
                    <th scope="col" className={`${th} text-right`}>Change</th>
                    <th scope="col" className={th}>Supplier or job order</th>
                    <th scope="col" className={th}>Recorded by</th>
                    <th scope="col" className={th}>Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((l) => (
                    // INV-15: a cancelled line stays, its change and text struck through, like the stock card.
                    <tr key={l.id} className="border-b border-rule last:border-0 hover:bg-copy-2">
                      <td className={`${td} tabular-nums`}>{formatDate(l.movedOn)}</td>
                      <td className={td}>{l.kind}</td>
                      <td className={td}><Link href={`/inventory/items/${l.itemId}`} className={nameLink}>{l.item}</Link></td>
                      <td className={`${td} text-right tabular-nums ${l.cancelled ? "text-slate" : out(l.quantity) ? "text-danger" : "text-ink"}`}>
                        <span className={l.cancelled ? "line-through" : ""}>{out(l.quantity) ? `−${amount(l.quantity.slice(1))}` : `+${amount(l.quantity)}`}</span> <span className="text-slate">{l.unit}</span>
                      </td>
                      <td className={`${td} text-slate`}>
                        <span className={l.cancelled ? "line-through" : ""}>{movementDetails(l)}</span>
                        {l.cancelled ? <Status tone="grey" className="ml-2">Cancelled</Status> : null}
                        {/* INV-15: read only here; the stock card opens what changed. */}
                        {l.changed ? <Status tone="navy" className="ml-2">Changed</Status> : null}
                      </td>
                      <td className={td}>{l.employee ?? "—"}</td>
                      <td className={td}>
                        {l.photoPath ? (
                          <a href={`/inventory/files/${l.photoPath}`} target="_blank" rel="noopener" className={nameLink}
                            aria-label={`Open the receipt of the ${l.kind.toLowerCase()} of ${l.item} on ${formatDate(l.movedOn)}`}>View</a>
                        ) : <span className="text-slate">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* The item table's page footer, without totals. */}
            <div className="grid items-center gap-x-4 border-t border-hairline px-5 text-sm max-md:gap-y-1 max-md:py-2 md:grid-cols-[1fr_auto_1fr]">
              <p className="text-slate tabular-nums">
                <span className="text-ink">{(current - 1) * PAGE + 1}–{(current - 1) * PAGE + pageRows.length}</span> of {list.length} {list.length === 1 ? "movement" : "movements"}
              </p>
              <Pager current={current} pages={pages} onPage={setPage} />
            </div>
          </>
        ) : (
          <EmptyState flat title={query ? `Nothing ${scope} matches "${query}".` : range.start ? `No movements ${scope}.` : supplier ? `No receipts from ${supplier} yet.` : `No movements in ${month?.name}.`} />
        )}
      </section>
    </>
  );
}
