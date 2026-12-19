"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpward, ChevronLeft, ChevronRight, Search, SwapVert, Visibility, VisibilityOff } from "@material-symbols-svg/react/w300";
import { btnOutline, card } from "@/components/ui";
import { formatPeso, sum } from "@/lib/money";
import { pageNumbers } from "@/lib/pages";

const PAGE = 25;
const pageButton = "grid size-7 place-items-center rounded-md text-sm focus-visible:outline-2 focus-visible:outline-link";

export type ListColumn = {
  key: string;
  label: string;
  money?: boolean;
  strong?: boolean;
  /**
   * The row key holding the full ID number, which an eye button in the header
   * shows (REC-3). A sort button beside it puts "Missing" ones first.
   */
  full?: string;
};
export type ListRow = Record<string, string | boolean | null>;

// Government remittances' lists (direction B, design/reports.md): a heading with
// the count and search, then a card with a strong header, striped rows, a totals
// row over a navy rule and a pager. Rows need id, href, name; `flag` names
// missing ID numbers (an amber dot after the name), `inactive` greys the name.
// The ID column's sort button lists employees with no ID number first.
export function RemittanceList(props: {
  title: string;
  sub: string;
  minor?: boolean;
  columns: ListColumn[];
  rows: ListRow[];
  noun: [string, string];
  caption: string;
  /** Search these keys, and keep the search and page in the address (?q=, ?page=). */
  searchKeys?: string[];
  searchLabel?: string;
}) {
  const params = useSearchParams();
  const kept = Boolean(props.searchKeys);
  const [query, setQuery] = useState(() => (kept ? (params.get("q") ?? "") : ""));
  const [page, setPage] = useState(() => (kept ? Math.max(1, Number(params.get("page")) || 1) : 1));
  const [showFull, setShowFull] = useState(false);
  const [missingFirst, setMissingFirst] = useState(() => kept && params.get("missing") === "first");

  useEffect(() => {
    if (!kept) return;
    const url = new URL(window.location.href);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    if (page > 1) url.searchParams.set("page", String(page));
    else url.searchParams.delete("page");
    if (missingFirst) url.searchParams.set("missing", "first");
    else url.searchParams.delete("missing");
    history.replaceState(null, "", url);
  }, [kept, query, page, missingFirst]);

  const q = query.trim().toLowerCase();
  const found = q ? props.rows.filter((r) => props.searchKeys!.some((k) => String(r[k] ?? "").toLowerCase().includes(q))) : props.rows;
  // Missing first keeps each group in name order (the sort is stable).
  const idKey = props.columns.find((c) => c.full)?.full;
  const shown = missingFirst && idKey ? [...found].sort((a, b) => Number(b[idKey] === "Missing") - Number(a[idKey] === "Missing")) : found;
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages);
  const pageRows = shown.slice((current - 1) * PAGE, current * PAGE);
  const noun = (n: number) => props.noun[n === 1 ? 0 : 1];
  const right = (c: ListColumn) => (c.money ? "text-right" : "text-left");
  const value = (r: ListRow, c: ListColumn) => r[(showFull && c.full) || c.key];

  return (
    <section aria-label={props.title}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className={props.minor ? "text-sm font-semibold text-ink" : "font-display text-[1.625rem] leading-tight font-bold tracking-tight text-heading"}>
            {props.title}
            <span className={`ml-2 font-sans font-normal text-slate tabular-nums ${props.minor ? "" : "text-base"}`}>{props.rows.length}</span>
          </h2>
          <p className="mt-0.5 text-sm text-slate">{props.sub}</p>
        </div>
        {kept ? (
          <label className="relative max-sm:basis-full">
            <span className="sr-only">{props.searchLabel}</span>
            <Search width={15} height={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={props.searchLabel}
              className="h-9 w-64 rounded-md border border-line bg-surface pr-3 pl-8 text-sm text-ink placeholder:text-placeholder hover:border-line-strong focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link max-sm:w-full"
            />
          </label>
        ) : null}
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap tabular-nums">
            <caption className="sr-only">{props.caption}</caption>
            <thead>
              <tr className="border-b border-hairline bg-copy-2">
                {props.columns.map((c) => (
                  <th key={c.key} scope="col" className={`h-9 px-3 text-xs font-semibold text-ink first:pl-5 last:pr-5 ${right(c)}`}>
                    {c.label}
                    {c.full ? (
                      <button
                        type="button"
                        onClick={() => setShowFull((s) => !s)}
                        aria-pressed={showFull}
                        aria-label={showFull ? "Hide full ID numbers" : "Show full ID numbers"}
                        className="ml-1 inline-grid size-6 place-items-center rounded-md align-middle text-slate hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-link"
                      >
                        {showFull ? <VisibilityOff width={16} height={16} aria-hidden="true" /> : <Visibility width={16} height={16} aria-hidden="true" />}
                      </button>
                    ) : null}
                    {c.full ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMissingFirst((m) => !m);
                          setPage(1);
                        }}
                        aria-pressed={missingFirst}
                        aria-label="Show missing ID numbers first"
                        title={missingFirst ? "Missing first. Click for name order." : "Show missing first"}
                        className={`ml-0.5 inline-grid size-6 place-items-center rounded-md align-middle hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-link ${missingFirst ? "bg-surface text-ink" : "text-slate"}`}
                      >
                        {missingFirst ? <ArrowUpward width={16} height={16} aria-hidden="true" /> : <SwapVert width={16} height={16} aria-hidden="true" />}
                      </button>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r) => (
                <tr key={String(r.id)} className="even:bg-mist hover:bg-copy-2">
                  {props.columns.map((c, i) =>
                    i === 0 ? (
                      <th key={c.key} scope="row" className="px-3 py-2.5 pl-5 text-left font-normal">
                        <Link href={String(r.href)} className={r.inactive ? "text-slate hover:underline" : "text-link hover:text-link-hover hover:underline"}>
                          {String(r[c.key])}
                        </Link>
                        {r.flag ? (
                          <span role="img" aria-label={String(r.flag)} title={String(r.flag)} className="ml-1.5 inline-block size-1.5 rounded-full bg-leave-ink align-middle" />
                        ) : null}
                      </th>
                    ) : (
                      <td
                        key={c.key}
                        className={`px-3 py-2.5 last:pr-5 ${right(c)} ${c.strong ? "font-semibold text-entered" : value(r, c) === "Missing" ? "font-medium text-notice-ink" : "text-ink"}`}
                      >
                        {c.money ? formatPeso(String(r[c.key])) : String(value(r, c) ?? "—")}
                      </td>
                    ),
                  )}
                </tr>
              ))}
              {shown.length ? null : (
                <tr>
                  <td colSpan={props.columns.length} className="px-5 py-6 text-slate">
                    Nothing matches.{" "}
                    <button type="button" onClick={() => setQuery("")} className="font-medium text-link hover:underline">
                      Clear the search
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
            {shown.length ? (
              <tfoot>
                <tr className="border-t-2 border-navy-800 font-semibold">
                  {props.columns.map((c, i) =>
                    i === 0 ? (
                      <th key={c.key} scope="row" className="px-3 py-2.5 pl-5 text-left text-ink">
                        {shown.length} {noun(shown.length)}
                      </th>
                    ) : (
                      <td key={c.key} className={`px-3 py-2.5 last:pr-5 text-entered ${right(c)}`}>
                        {c.money ? formatPeso(sum(shown.map((r) => String(r[c.key])))) : null}
                      </td>
                    ),
                  )}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
        <nav aria-label={`${props.title} pages`} className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-5 py-2 text-sm">
          <p className="text-slate tabular-nums">
            {shown.length ? `Showing ${(current - 1) * PAGE + 1}–${(current - 1) * PAGE + pageRows.length} of ${shown.length}` : `No ${props.noun[1]}`}
          </p>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous page" disabled={current === 1} onClick={() => setPage(current - 1)} className={`${pageButton} text-slate hover:bg-copy-2 hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent`}>
              <ChevronLeft width={16} height={16} aria-hidden="true" />
            </button>
            {pageNumbers(current, pages).map((n, i, all) => (
              <span key={n} className="flex items-center gap-1">
                {i && n - all[i - 1]! > 1 ? <span className="px-1 text-slate">…</span> : null}
                <button
                  type="button"
                  aria-current={n === current ? "page" : undefined}
                  onClick={() => setPage(n)}
                  className={`${pageButton} tabular-nums ${n === current ? "bg-navy-800 font-semibold text-on-navy" : "text-ink hover:bg-copy-2"}`}
                >
                  {n}
                </button>
              </span>
            ))}
            <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)} className={`${btnOutline} ml-2 h-8 disabled:opacity-40 disabled:hover:bg-surface`}>
              Next page
              <ChevronRight width={14} height={14} aria-hidden="true" />
            </button>
          </div>
        </nav>
      </div>
    </section>
  );
}
