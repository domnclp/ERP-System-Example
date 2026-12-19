"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Close, Description, Download, Edit, Search, Visibility, Warning } from "@material-symbols-svg/react/w300";
import { Pager } from "@/components/data-table";
import { Dialog } from "@/components/dialog";
import { EmptyState } from "@/components/page-header";
import { Status } from "@/components/status";
import { btnOutline, card, cardTd as td, cardTh as th, nameLink, rowIcon } from "@/components/ui";
import { formatDate, formatStamp } from "@/lib/dates";
import { rowActions } from "@/lib/inventory";
import { formatPeso, peso } from "@/lib/money";
import { findsReceipt, receiptTotal, totalSpent, type Receipt } from "@/lib/receipts";
import { CancelMovementButton, ChangeList } from "../change-controls";
import type { Change } from "../data";

type Row = Receipt & { flags: string[] };
const PAGE = 15; // the item table's page size
const amount = (q: string) => Number(q).toLocaleString("en-US");
const itemsLine = (r: Receipt) => (r.lines.length === 1 ? r.lines[0].item : `${r.lines[0].item} and ${r.lines.length - 1} more`);

// INV-5: the search, Needs a look and the page run in the browser over the month's receipts, or one supplier's.
// The month or supplier, search, Needs a look and page stay in the address. A new supplier loads from the server.
export function ReceiptList({ rows, changes, canChange, suppliers, supplierId, month, scope, initial }: {
  rows: Row[];
  // INV-9: the changes of the receipts shown, and whether Change and Cancel are offered (Inventory Edit).
  changes: Change[];
  canChange: boolean;
  suppliers: { id: string; name: string }[];
  supplierId: string | null;
  // The month in the address: null for this month or with a supplier.
  month: string | null;
  // "in November 2026" or "from Sinag Packaging Trading".
  scope: string;
  initial: { q: string; check: boolean; page: number };
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  // By id, so the View shows a cancel or change as soon as the page refreshes.
  const [viewingId, setViewingId] = useState<string | null>(null);
  const viewing = rows.find((r) => r.id === viewingId) ?? null;
  const [q, setQ] = useState(initial.q);
  const [check, setCheck] = useState(initial.check);
  const [page, setPage] = useState(initial.page);
  const query = q.trim();

  const list = rows.filter((r) => findsReceipt(r, query) && (!check || r.flags.length));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const current = Math.min(page, pages);
  const pageRows = list.slice((current - 1) * PAGE, current * PAGE);

  const href = (supplier = supplierId, keep = true) => {
    const p = new URLSearchParams();
    if (supplier) p.set("supplier", supplier);
    else if (month) p.set("month", month);
    if (keep && query) p.set("q", query);
    if (keep && check) p.set("check", "1");
    if (keep && current > 1) p.set("page", String(current));
    return p.size ? `/inventory/receipts?${p}` : "/inventory/receipts";
  };
  const here = href();
  useEffect(() => history.replaceState(null, "", here), [here]);
  const view = (r: Row) => { setViewingId(r.id); dialog.current?.showModal(); };

  return (
    <section aria-labelledby="receipts" className={card}>
      <div className="flex flex-wrap items-center gap-2 border-b border-hairline py-3 pr-3 pl-5">
        <h2 id="receipts" className="mr-auto text-base font-semibold text-ink">
          Receipts <span className="text-sm font-normal text-slate tabular-nums">{list.length === rows.length ? rows.length : `${list.length} of ${rows.length}`}</span>
        </h2>
        {check ? (
          <button type="button" onClick={() => { setCheck(false); setPage(1); }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-notice-line bg-notice-bg px-2.5 text-sm text-notice-ink focus-visible:outline-2 focus-visible:outline-link">
            Needs a look <Close width={14} height={14} aria-hidden="true" /><span className="sr-only">, show all receipts</span>
          </button>
        ) : null}
        {/* On phones the supplier and search take their own line. */}
        <div className="flex items-center gap-1 max-sm:order-last max-sm:basis-full">
          <label>
            <span className="sr-only">Supplier</span>
            <select value={supplierId ?? ""} onChange={(e) => router.push(href(e.target.value || null, false))}
              className="h-8 max-w-56 rounded-md bg-transparent px-2 text-sm text-ink hover:bg-copy-2 focus-visible:bg-copy-2 focus-visible:outline-2 focus-visible:outline-link">
              <option value="">All suppliers</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="relative max-sm:flex-1">
            <span className="sr-only">Search receipts</span>
            <Search width={15} height={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-slate" />
            <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} autoComplete="off" placeholder="Supplier, item, proof or name…"
              className="h-8 w-64 rounded-md bg-transparent pr-2 pl-7 text-sm text-ink placeholder:text-placeholder hover:bg-copy-2 focus-visible:bg-copy-2 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link max-sm:w-full" />
          </label>
        </div>
      </div>
      {list.length ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[72rem] table-fixed text-sm">
              <thead>
                <tr className="border-b border-hairline">
                  {/* Set widths, so the columns don't shift from month to month. */}
                  <th scope="col" className={`${th} w-40`}>Date</th>
                  <th scope="col" className={`${th} w-52`}>Supplier</th>
                  <th scope="col" className={`${th} w-44`}>Proof of purchase</th>
                  <th scope="col" className={th}>Items</th>
                  <th scope="col" className={`${th} w-36 text-right`}>Total</th>
                  <th scope="col" className={`${th} w-40`}>Received by</th>
                  <th scope="col" className={`${th} w-24`}><span className="sr-only">Receipt</span></th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  // INV-9: a cancelled receipt stays listed, its items and total struck through.
                  <tr key={r.id} className="border-b border-rule last:border-0 hover:bg-copy-2">
                    <td className={`${td} tabular-nums`}>{formatDate(r.date)}</td>
                    <td className={`${td} truncate`}>
                      {supplierId ? r.supplier : (
                        <button type="button" onClick={() => router.push(href(suppliers.find((s) => s.name === r.supplier)?.id ?? null, false))} className={nameLink}>{r.supplier}</button>
                      )}
                    </td>
                    <td className={`${td} truncate`}>{r.proofKind} <span className="text-slate">{r.proofNumber}</span></td>
                    <td className={`${td} h-auto py-2 whitespace-normal`}>
                      <span className={r.cancelled ? "text-slate line-through" : ""}>{itemsLine(r)}</span>
                      {r.cancelled ? <Status tone="grey" className="ml-2">Cancelled</Status> : null}
                      {r.returned.length ? <span className="ml-2 rounded bg-notice-bg px-1.5 py-0.5 text-xs text-notice-ink">Returned some</span> : null}
                      {r.flags.length ? (
                        <span className="mt-0.5 flex items-center gap-1 text-xs text-leave-ink">
                          <Warning width={12} height={12} aria-hidden="true" />{r.flags.join(" · ")}
                        </span>
                      ) : null}
                    </td>
                    <td className={`${td} text-right tabular-nums ${r.cancelled ? "text-slate line-through" : ""}`}>{formatPeso(receiptTotal(r))}</td>
                    <td className={`${td} truncate`}>{r.receiver}</td>
                    <td className={`${td} py-0 text-right`}>
                      <span className="inline-flex gap-0.5">
                        <button type="button" onClick={() => view(r)} title="View" aria-label={`View ${r.proofKind} ${r.proofNumber}`} className={rowIcon}>
                          <Visibility width={16} height={16} aria-hidden="true" />
                        </button>
                        <a href={`/inventory/receipts/${r.id}/export`} download title="Export" aria-label={`Export ${r.proofKind} ${r.proofNumber} as CSV`} className={rowIcon}>
                          <Download width={16} height={16} aria-hidden="true" />
                        </a>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* The item table's page footer (design/components.md › Tables), with the spend of every shown receipt. */}
          <div className="rounded-b-[7px] border-t border-hairline">
            <div className="grid items-center gap-x-4 px-5 text-sm max-md:gap-y-1 max-md:py-2 md:grid-cols-[1fr_auto_1fr]">
              <p className="text-slate tabular-nums">
                <span className="text-ink">{(current - 1) * PAGE + 1}–{(current - 1) * PAGE + pageRows.length}</span> of {list.length} receipts
              </p>
              <Pager current={current} pages={pages} onPage={setPage} />
              <p className="text-slate md:justify-self-end">
                {query || check ? "Filtered total" : "Total spent"}
                <span className="ml-2 text-base font-bold tracking-tight text-ink tabular-nums">{formatPeso(totalSpent(list))}</span>
              </p>
            </div>
          </div>
        </>
      ) : (
        <EmptyState flat title={query ? `Nothing ${scope} matches "${query}".` : check ? `Nothing ${scope} needs a look.` : supplierId ? `No receipts ${scope} yet.` : `No receipts ${scope}.`} />
      )}
      <Dialog ref={dialog} title={viewing ? `${viewing.proofKind} ${viewing.proofNumber}` : "Receipt"}
        sub={viewing ? `${viewing.supplier} · ${formatDate(viewing.date)} · Received by ${viewing.receiver}` : undefined}>
        {viewing ? <ReceiptView r={viewing} changes={changes.filter((c) => c.movementId === viewing.id)} canChange={canChange} /> : null}
      </Dialog>
    </section>
  );
}

// The whole receipt: a cancel's reason, who and when, what needs a look, every line with its unit price, the returns,
// the total, the proof, what changed, Change, Cancel and Export (INV-9).
function ReceiptView({ r, changes, canChange }: { r: Row; changes: Change[]; canChange: boolean }) {
  const cell = "py-2 text-right tabular-nums";
  const offers = rowActions({ kind: "Receipt", cancelled: !!r.cancelled, locked: r.locked, returned: r.returned.length > 0, left: "0", closed: r.closed });
  return (
    <div className="mt-4 space-y-4">
      {r.cancelled ? (
        <p className="rounded-md border border-hairline bg-copy-2 px-4 py-2 text-sm text-slate">
          <Status tone="grey">Cancelled</Status>
          <span className="block">{r.cancelled.reason} · {r.cancelled.by ?? "Someone no longer here"} · {formatStamp(r.cancelled.at)}</span>
        </p>
      ) : null}
      {r.flags.length ? (
        <ul className="rounded-md border border-notice-line bg-notice-bg px-4 py-2 text-sm text-notice-ink">
          {r.flags.map((f) => <li key={f} className="flex items-center gap-1.5"><Warning width={14} height={14} aria-hidden="true" />{f}</li>)}
        </ul>
      ) : null}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-hairline text-left text-xs text-slate">
            <th scope="col" className="py-2 font-medium">Item</th>
            <th scope="col" className="py-2 text-right font-medium">Quantity</th>
            <th scope="col" className="py-2 text-right font-medium">Unit price</th>
            <th scope="col" className="py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {r.lines.map((l, i) => (
            <tr key={i} className="border-b border-rule">
              <td className="py-2"><a href={`/inventory/items/${l.itemId}`} className={nameLink}>{l.item}</a></td>
              <td className={cell}>{amount(l.quantity)} <span className="text-slate">{l.unit}</span></td>
              <td className={cell}>{l.total == null ? "—" : formatPeso(peso(l.total).div(l.quantity))}</td>
              <td className={cell}>{l.total == null ? "—" : formatPeso(l.total)}</td>
            </tr>
          ))}
          {r.returned.map((l, i) => (
            <tr key={`r${i}`} className="border-b border-rule text-danger">
              <td className="py-2">Returned {formatDate(l.date)}: {l.item}</td>
              <td className={cell}>−{amount(l.quantity)} {l.unit}</td>
              <td colSpan={2} />
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3} className="pt-2 text-right font-semibold">Total</th>
            <td className="pt-2 text-right font-semibold tabular-nums">{formatPeso(receiptTotal(r))}</td>
          </tr>
        </tfoot>
      </table>
      {changes.length ? (
        <section aria-label="What changed" className="border-t border-hairline pt-3">
          <h3 className="mb-2 text-sm font-semibold text-ink">What changed</h3>
          <ChangeList changes={changes} withItem />
        </section>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        {r.photo ? (
          <a href={`/inventory/files/${r.photo}`} target="_blank" rel="noopener" className={`${nameLink} inline-flex items-center gap-1 text-sm`}>
            <Description width={14} height={14} aria-hidden="true" />View proof of purchase
          </a>
        ) : <span className="text-sm text-slate">No proof photo.</span>}
        <div className="flex gap-2">
          {canChange && offers.change ? (
            <Link href={`/inventory/movements/${r.id}/change`} className={`${btnOutline} gap-1.5`}>
              <Edit width={15} height={15} aria-hidden="true" />Change
            </Link>
          ) : null}
          {canChange && offers.cancel ? <CancelMovementButton id={r.id} kind="Receipt" what={`${r.proofKind} ${r.proofNumber}`} labelled /> : null}
          <a href={`/inventory/receipts/${r.id}/export`} download className={`${btnOutline} gap-1.5`}>
            <Download width={15} height={15} aria-hidden="true" />Export
          </a>
        </div>
      </div>
    </div>
  );
}
