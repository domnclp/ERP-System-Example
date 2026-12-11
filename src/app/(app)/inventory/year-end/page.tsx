import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status } from "@/components/status";
import { card, nameLink, td, th } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatStamp, todayInManila } from "@/lib/dates";
import { yearEndYear } from "@/lib/year-end";
import { SaveYearEndListButton } from "./controls";
import { loadSavedLists, loadYearEndPreview, loadYearEndStates, type Stockroom } from "./data";
import { YearEndTables } from "./year-end-tables";

export const metadata: Metadata = {
  title: "Year-end · Acme Enterprises",
};

const STOCKROOMS: Stockroom[] = ["Materials", "Office"];

export default function YearEndPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href="/inventory">Inventory</BackLink>
      <PageHeader title="Year-end" sub="Each year's list of stock at Dec 31, at its average unit price, for BIR." />
      <Suspense fallback={<div className={`${card} h-64`} />}>
        <YearEnd />
      </Suspense>
    </div>
  );
}

// INV-20: needs Inventory View. In December and January, or while last year's Year-end count has no list, the
// year's card shows each stockroom's count; once both are done, Inventory Approve sees the list and saves it.
async function YearEnd() {
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view")) {
    return <EmptyState title="You can't see inventory">Ask the Super Admin for Inventory View if you need it.</EmptyState>;
  }
  const today = todayInManila();
  const year = yearEndYear(today) ?? Number(today.slice(0, 4)) - 1;
  const [saved, state] = await Promise.all([loadSavedLists(), loadYearEndStates(year)]);
  const open = !saved.some((l) => l.year === year) && (yearEndYear(today) !== null || STOCKROOMS.some((s) => state(s) !== "not started"));

  return (
    <div className="space-y-8">
      {open ? <YearCard year={year} state={state} approve={me.can("inventory", "approve")} /> : null}
      <section aria-labelledby="saved">
        <h2 id="saved" className="mb-3 text-base font-semibold text-ink">Saved lists</h2>
        {saved.length ? (
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline">
                  <th scope="col" className={th}>Year</th>
                  <th scope="col" className={th}>Saved by</th>
                </tr>
              </thead>
              <tbody>
                {saved.map((l) => (
                  <tr key={l.year} className="border-b border-rule last:border-0">
                    <th scope="row" className={`${td} text-left font-medium`}>
                      <Link href={`/inventory/year-end/${l.year}`} className={nameLink}>Dec 31, {l.year}</Link>
                    </th>
                    <td className={`${td} text-slate`}><span className="text-ink">{l.savedBy}</span> · {formatStamp(l.savedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No list saved yet.">Each year&apos;s list shows here once it&apos;s saved.</EmptyState>
        )}
      </section>
    </div>
  );
}

async function YearCard({ year, state, approve }: { year: number; state: Awaited<ReturnType<typeof loadYearEndStates>>; approve: boolean }) {
  const ready = STOCKROOMS.every((s) => state(s) === "done");
  const preview = ready && approve ? await loadYearEndPreview(year) : null;
  return (
    <section aria-labelledby="year" className="space-y-6">
      <div className={`${card} px-5 py-4`}>
        <h2 id="year" className="text-base font-semibold text-ink">Year-end list for {year}</h2>
        <p className="mt-1 text-sm text-slate">It&apos;s saved once both stockrooms&apos; Year-end counts are sent and no difference is waiting.</p>
        <ul className="mt-3 divide-y divide-rule">
          {STOCKROOMS.map((s) => {
            const now = state(s);
            return (
              <li key={s} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className="w-24 font-medium text-ink">{s}</span>
                {now === "done" ? <Status tone="green">Done</Status>
                  : now === "waiting" ? <><Status tone="amber">Waiting</Status><Link href="/inventory/waiting-counts" className={nameLink}>A difference waits on Waiting counts</Link></>
                  : <><span className="text-slate">Not started</span><Link href="/inventory/count" className={nameLink}>Count</Link></>}
              </li>
            );
          })}
        </ul>
        {ready && !approve ? <p className="mt-3 text-sm text-slate">Someone with Inventory Approve saves the list.</p> : null}
      </div>
      {preview ? (
        <>
          {preview.atZero.length || preview.noCost.length ? (
            <div className={`${card} space-y-3 px-5 py-4 text-sm`} role="note">
              {preview.noCost.length ? (
                <div>
                  <p className="font-medium text-danger">{preview.noCost.length} with stock and no unit cost. They add ₱0.00. Type an opening unit cost on the item page before saving.</p>
                  <ItemLinks items={preview.noCost} />
                </div>
              ) : null}
              {preview.atZero.length ? (
                <div>
                  <p className="font-medium text-ink">{preview.atZero.length} at 0 on Dec 31, so not on the list. Check none is missing a receipt.</p>
                  <ItemLinks items={preview.atZero} />
                </div>
              ) : null}
            </div>
          ) : null}
          <YearEndTables lines={preview.lines} />
          <div className="flex justify-end"><SaveYearEndListButton year={year} lines={preview.lines.map((l) => ({ item: l.itemId, quantity: l.quantity, unit_cost: l.unitCost }))} /></div>
        </>
      ) : null}
    </section>
  );
}

function ItemLinks({ items }: { items: { id: string; label: string }[] }) {
  return (
    <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
      {items.map((i) => <li key={i.id}><Link href={`/inventory/items/${i.id}`} className={nameLink}>{i.label}</Link></li>)}
    </ul>
  );
}
