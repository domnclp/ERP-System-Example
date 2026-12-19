"use client";

import { useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { Add, Close, Search } from "@material-symbols-svg/react/w300";
import { DepartmentTag } from "@/components/department-tag";
import { EmptyState } from "@/components/page-header";
import { Status } from "@/components/status";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { btnPrimary, btnSecondary, card, countChip, input, td, th } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { categoryColour } from "@/lib/labels";
import { saveCounts, sendYearEndCount, type CountsResult } from "./actions";
import type { loadCountItems } from "./data";

type Item = Awaited<ReturnType<typeof loadCountItems>>[number];
type Stockroom = Item["stockroom"];
type Typed = { id: string; counted: string };

const WAITING = "Waiting for approval";
// What the box takes: digits with up to 2 decimals. The save checks it again.
const TYPABLE = /^\d{0,10}(\.\d{0,2})?$/;
const lastCount = (i: Item) => (!i.countedOn ? "Not counted yet" : `${i.countState === "refused" ? "Refused, counted" : "Counted"} ${formatDate(i.countedOn)}`);

// INV-10: press Count next to an item and type what is on the shelf; Counts to save lists every filled row, and one button saves them.
// With yearEnd, the items are one stockroom's, and one button sends them all once each has a number.
export function CountForm({ items, categories, yearEnd }: {
  items: Item[]; categories: { name: string; stockroom: Stockroom }[]; yearEnd?: { stockroom: Stockroom; year: number };
}) {
  const router = useRouter();
  const [yearEndId] = useState(() => crypto.randomUUID());
  const [stockroom, setStockroom] = useState<Stockroom>(yearEnd?.stockroom ?? "Materials");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  // By item id, kept while the filters change.
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const [outcome, setOutcome] = useState<CountsResult>({});
  const [pending, startTransition] = useTransition();
  // The one row showing its box.
  const [open, setOpen] = useState("");

  const errors = outcome.fields ?? {};
  const results = outcome.results ?? {};
  const filled = items.filter((i) => i.countState !== "waiting" && typed[i.id]?.counted.trim());
  const matches = (i: Item) =>
    i.stockroom === stockroom && (!category || i.category === category) && i.label.toLowerCase().includes(query.trim().toLowerCase());
  const shown = items.filter(matches);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const categoryNames = categories.map((c) => c.name);
  const tabOrder = ["", ...categories.filter((c) => c.stockroom === stockroom).map((c) => c.name)];
  const missing = items.filter((i) => !typed[i.id]?.counted.trim());
  const waiting = items.filter((i) => i.countState === "waiting").length;
  const saved = Object.keys(results).length;
  const failed = Object.keys(errors).length;

  const without = <T,>(record: Record<string, T>, ids: string[]) => Object.fromEntries(Object.entries(record).filter(([k]) => !ids.includes(k)));

  function type(item: string, counted: string) {
    // A new id for every new value; saving the same value again reuses it, so it changes nothing.
    setTyped((t) => ({ ...t, [item]: { id: crypto.randomUUID(), counted } }));
    setOutcome((o) => ({ fields: without(o.fields ?? {}, [item]), results: without(o.results ?? {}, [item]) }));
  }

  // Enter and Escape close the box and keep the keyboard on that row.
  function onBoxKey(item: string, e: React.KeyboardEvent) {
    if (e.key !== "Enter" && e.key !== "Escape") return;
    e.preventDefault();
    flushSync(() => setOpen(""));
    document.getElementById(`count-${item}`)?.focus();
  }

  function pickStockroom(next: Stockroom) {
    setStockroom(next);
    setCategory("");
  }

  function onTabKey(index: number, e: React.KeyboardEvent) {
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabOrder.length - 1 }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    const to = (target + tabOrder.length) % tabOrder.length;
    setCategory(tabOrder[to]);
    tabs.current[to]?.focus();
  }

  function send(year: number) {
    startTransition(async () => {
      try {
        const sent = await sendYearEndCount({ id: yearEndId, stockroom, year, rows: items.map((i) => ({ item: i.id, ...typed[i.id] })) });
        if (sent.error) setOutcome({ error: sent.error });
        else router.replace("/inventory/count");
      } catch {
        // The same id, so sending again can't count the stockroom twice.
        setOutcome({ error: "Couldn't send. Check your connection and try again." });
      }
    });
  }

  function save() {
    startTransition(async () => {
      try {
        const next = await saveCounts(filled.map((i) => ({ item: i.id, ...typed[i.id] })));
        // Rows saved earlier keep their result.
        setOutcome((o) => ({ ...next, results: { ...o.results, ...next.results } }));
        setTyped((t) => without(t, Object.keys(next.results ?? {})));
      } catch {
        // The ids stay, so saving again can't count a row twice.
        setOutcome((o) => ({ results: o.results, error: "Couldn't save. Check your connection and try again." }));
      }
    });
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          {yearEnd ? <h2 className="text-base font-semibold text-ink">Year-end count · {yearEnd.stockroom}</h2> : <div role="group" aria-label="Stockroom" className="inline-flex items-center rounded-md border border-hairline bg-surface p-0.5">
            {(["Materials", "Office"] as const).map((sr) => (
              <button key={sr} type="button" aria-pressed={stockroom === sr} onClick={() => pickStockroom(sr)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${stockroom === sr ? "bg-navy-800 text-on-navy" : "text-slate hover:text-ink"}`}>
                {sr}
                <span className={countChip(items.filter((i) => i.stockroom === sr).length, stockroom === sr)}>{items.filter((i) => i.stockroom === sr).length}</span>
              </button>
            ))}
          </div>}
          <div className="relative min-w-52 flex-1 sm:ml-auto sm:max-w-xs">
            <Search width={16} height={16} aria-hidden="true" className="pointer-events-none absolute top-3 left-3 text-slate" />
            <input type="search" aria-label="Search items by name" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} className={`${input} h-10! pl-9`} />
          </div>
        </div>

        {/* Built like Inventory's category tabs; arrow keys, Home and End move between them (ARIA tabs pattern). */}
        <div role="tablist" aria-label="Categories" className="relative isolate flex flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-hairline">
          {tabOrder.map((c, idx) => (
            <button key={c || "all"} ref={(el) => { tabs.current[idx] = el; }} type="button" role="tab" id={`count-tab-${idx}`}
              aria-selected={category === c} aria-controls="count-panel" tabIndex={category === c ? 0 : -1}
              onClick={() => setCategory(c)} onKeyDown={(e) => onTabKey(idx, e)}
              className={`-mb-px inline-flex items-center border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${category === c ? "border-transparent font-semibold text-ink" : "border-transparent font-medium text-slate hover:border-hairline hover:text-ink"}`}>
              {c || `All ${stockroom}`}
            </button>
          ))}
          <SlidingHighlight bar className="bg-navy-800" />
        </div>

        <div role="tabpanel" id="count-panel" aria-labelledby={`count-tab-${tabOrder.indexOf(category)}`}>
          {shown.length ? (
            <div className={`${card} overflow-x-auto`}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-hairline">
                    <th scope="col" className={th}>Item</th>
                    <th scope="col" className={`${th} max-sm:hidden`}>Size</th>
                    <th scope="col" className={`${th} max-md:hidden`}>Category</th>
                    <th scope="col" className={`${th} max-sm:hidden`}>Last count</th>
                    <th scope="col" className={`${th} sm:w-64`}>On the shelf</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((i) => {
                    const error = errors[i.id];
                    const result = results[i.id];
                    // The button and box are taller than a line of text; the margins keep rows as tall as the rest.
                    const fit = error || result ? "-mt-2.5" : "-my-2.5";
                    return (
                      <tr key={i.id} className={`border-b border-rule last:border-0 ${typed[i.id]?.counted.trim() ? "bg-copy-2/60" : ""}`}>
                        <th scope="row" className={`${td} text-left font-medium text-ink`}>
                          {i.name}
                          {i.size ? <span className="block font-normal text-slate sm:hidden">{i.size}</span> : null}
                        </th>
                        <td className={`${td} text-ink max-sm:hidden`}>{i.size ?? "—"}</td>
                        <td className={`${td} max-md:hidden`}><DepartmentTag name={i.category} colour={categoryColour(categoryNames, i.category)} /></td>
                        <td className={`${td} text-slate max-sm:hidden`}>{lastCount(i)}</td>
                        <td className={td}>
                          {i.countState === "waiting" ? <Status tone="amber">{WAITING}</Status> : open === i.id || error ? (
                            <div className={`${fit} flex h-10 items-center gap-2 text-sm`}>
                              <input autoFocus={open === i.id} onBlur={() => setOpen((o) => (o === i.id ? "" : o))} onKeyDown={(e) => onBoxKey(i.id, e)} inputMode="decimal" autoComplete="off" maxLength={14} disabled={pending}
                                aria-label={`${i.label} on the shelf, in ${i.unit}`} aria-invalid={Boolean(error)} aria-describedby={error ? `error-${i.id}` : undefined}
                                value={typed[i.id]?.counted ?? ""} onChange={(e) => { if (TYPABLE.test(e.target.value)) type(i.id, e.target.value); }}
                                className={`${input} h-8! w-20! px-2! text-right tabular-nums focus-visible:ring-3 focus-visible:ring-link/15 focus-visible:outline-transparent!`} />
                              <span className="text-slate">{i.unit}</span>
                            </div>
                          ) : (
                            <button type="button" id={`count-${i.id}`} disabled={pending} onClick={() => setOpen(i.id)}
                              aria-label={typed[i.id]?.counted.trim() ? `Change the count of ${i.label}, ${typed[i.id].counted} ${i.unit}` : `Count ${i.label}`}
                              className={`${btnSecondary} ${fit} -ml-2.5 flex! h-10 w-fit tabular-nums ${typed[i.id]?.counted.trim() ? "text-ink!" : ""}`}>
                              {typed[i.id]?.counted.trim() ? `${typed[i.id].counted} ${i.unit}` : <><Add width={14} height={14} aria-hidden="true" />Count</>}
                            </button>
                          )}
                          {error ? <p id={`error-${i.id}`} className="mt-1 text-xs text-danger">{error}</p> : null}
                          {result && !(result === WAITING && i.countState === "waiting") ? (
                            <p className="mt-1"><Status tone={result === "Matches" ? "green" : result === WAITING ? "amber" : "navy"}>{result}</Status></p>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No items to show">Change the category or the search.</EmptyState>
          )}
        </div>
      </div>

      {yearEnd ? (
        // Still to count: every item without a number. Below 1280px it's a bar that stays in reach.
        <aside aria-label="Still to count" className="sticky z-10 rounded-lg border border-hairline bg-surface px-5 py-4 max-xl:bottom-3 max-xl:order-last max-xl:shadow-float xl:top-4">
          <h2 className="text-base font-semibold text-ink max-xl:hidden">Still to count</h2>
          <p role="status" className="mt-1 text-sm text-slate">
            {missing.length ? `${missing.length} of ${items.length} ${items.length === 1 ? "item needs" : "items need"} a number.` : `All ${items.length} items have a number.`}
          </p>
          {missing.length ? (
            <ul className="mt-3 max-h-[50vh] divide-y divide-rule overflow-y-auto max-xl:hidden">
              {missing.map((i) => (
                <li key={i.id} className="py-2 text-sm">
                  <span className="block truncate text-ink">{i.label}</span>
                  <span className="block text-xs text-slate">{i.category}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {waiting ? (
            <p className="mt-3 text-sm text-danger">
              {waiting} {waiting === 1 ? "item has a count" : "items have counts"} waiting for approval. Have {waiting === 1 ? "it" : "them"} decided on Waiting counts, then send.
            </p>
          ) : null}
          {outcome.error ? <p role="alert" className="mt-3 text-sm text-danger">{outcome.error}</p> : null}
          <button type="button" onClick={() => send(yearEnd.year)} disabled={pending || missing.length > 0 || waiting > 0} className={`${btnPrimary} mt-4 w-full disabled:cursor-not-allowed disabled:opacity-60`}>
            {pending ? "Sending…" : "Send the Year-end count"}
          </button>
          <p className="mt-3 text-xs text-slate max-xl:hidden">
            Counts as of Dec 31, {yearEnd.year}. The stock on record stays hidden. Numbers stay on this page only until you send.
          </p>
        </aside>
      ) : (
      // Counts to save: every filled row, from any stockroom or category, before it's saved. Below 1280px it's a bar that stays in reach.
      <aside aria-label="Counts to save" className={`sticky z-10 ${filled.length || saved || failed || outcome.error ? "" : "max-xl:hidden"} rounded-lg border border-hairline bg-surface px-5 py-4 max-xl:bottom-3 max-xl:order-last max-xl:shadow-float xl:top-4`}>
        <h2 className="text-base font-semibold text-ink max-xl:hidden">Counts to save</h2>
        <p className="mt-1 text-sm text-slate max-xl:hidden">
          {filled.length ? `${filled.length} ${filled.length === 1 ? "item" : "items"}, from every stockroom and category.` : "Press Count on any row. It lists here, ready to save."}
        </p>
        {filled.length ? (
          <ul className="mt-3 max-h-[50vh] divide-y divide-rule overflow-y-auto max-xl:hidden">
            {filled.map((i) => (
              <li key={i.id} className="flex items-start gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">{i.label}</span>
                  <span className="block text-xs text-slate">{i.stockroom} · {i.category}</span>
                  {errors[i.id] ? <span className="block text-xs text-danger">{errors[i.id]}</span> : null}
                </span>
                <span className="font-medium text-ink tabular-nums">{typed[i.id].counted} {i.unit}</span>
                <button type="button" aria-label={`Clear ${i.label}`} disabled={pending} onClick={() => type(i.id, "")}
                  className="rounded p-1 text-slate hover:bg-copy-2 hover:text-ink"><Close width={14} height={14} aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-3 xl:mt-4 xl:block">
          <div className="mr-auto text-sm xl:mb-3">
            {outcome.error ? <p role="alert" className="text-danger">{outcome.error}</p> : null}
            <p role="status" className="text-ink">
              {saved ? `Saved ${saved} ${saved === 1 ? "count" : "counts"}. ` : ""}
              {failed ? <span className="text-danger">{failed} {failed === 1 ? "row wasn't" : "rows weren't"} saved. Fix {failed === 1 ? "it" : "them"} and save again.</span> : null}
            </p>
            {filled.length ? <p className="text-slate xl:hidden">{filled.length} {filled.length === 1 ? "row" : "rows"} filled. Save includes rows out of view.</p> : null}
          </div>
          {filled.length ? (
            <button type="button" onClick={save} disabled={pending} className={`${btnPrimary} xl:w-full`}>
              {pending ? "Saving…" : `Save ${filled.length} ${filled.length === 1 ? "count" : "counts"}`}
            </button>
          ) : null}
        </div>
        <p className="mt-3 text-xs text-slate max-xl:hidden">The stock on record stays hidden, so you count only what you see.</p>
      </aside>
      )}
    </div>
  );
}
