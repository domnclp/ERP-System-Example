import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status } from "@/components/status";
import { btnOutline, btnSecondary, card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatStamp, todayInManila } from "@/lib/dates";
import { yearEndYear } from "@/lib/year-end";
import { loadCategories } from "../data";
import { CountForm } from "./count-form";
import { loadCountItems, loadYearEndCounts } from "./data";

export const metadata: Metadata = {
  title: "Count · Acme Enterprises",
};

const STOCKROOMS = ["Materials", "Office"] as const;
type Stockroom = (typeof STOCKROOMS)[number];

export default function CountPage({ searchParams }: PageProps<"/inventory/count">) {
  return (
    <div>
      <BackLink href="/inventory">Inventory</BackLink>
      <PageHeader title="Count" sub="Press Count next to an item and type what you see on the shelf." />
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <Count searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// INV-10: needs Inventory Create; the write function checks it again. In December and January,
// ?year-end=Materials counts that stockroom's Year-end count.
async function Count({ searchParams }: Pick<PageProps<"/inventory/count">, "searchParams">) {
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view") || !me.can("inventory", "create")) {
    return <EmptyState title="You can't count stock">Ask the Super Admin for Inventory Create if you need it.</EmptyState>;
  }
  const year = yearEndYear(todayInManila());
  const [items, categories, sent, asked] = await Promise.all([
    loadCountItems(), loadCategories(), year ? loadYearEndCounts(year) : null, searchParams.then((p) => p["year-end"]),
  ]);
  const counting = year && sent && STOCKROOMS.find((s) => s === asked && !sent.has(s));
  return (
    <>
      {year && sent ? <YearEndCard year={year} sent={sent} counting={counting || null} /> : null}
      {counting ? (
        <CountForm key={counting} items={items.filter((i) => i.stockroom === counting)} categories={categories} yearEnd={{ stockroom: counting, year }} />
      ) : (
        <CountForm key="count" items={items} categories={categories} />
      )}
    </>
  );
}

// INV-10: each stockroom's Year-end count: sent, being counted, or a button to start it.
function YearEndCard({ year, sent, counting }: { year: number; sent: Awaited<ReturnType<typeof loadYearEndCounts>>; counting: Stockroom | null }) {
  return (
    <section aria-labelledby="year-end" className={`${card} mb-6 px-5 py-4`}>
      <h2 id="year-end" className="text-base font-semibold text-ink">Year-end count for {year}</h2>
      <p className="mt-1 text-sm text-slate">
        Counts every active item in a stockroom as of Dec 31, {year}. Send it after December&apos;s last movement and before January&apos;s first.
      </p>
      <ul className="mt-3 divide-y divide-rule">
        {STOCKROOMS.map((s) => {
          const done = sent.get(s);
          return (
            <li key={s} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <span className="w-24 font-medium text-ink">{s}</span>
              {done ? (
                <><Status tone="green">Sent</Status><span className="text-slate">{done.countedBy} · {formatStamp(done.countedAt)}</span></>
              ) : counting === s ? (
                <><Status tone="amber">Counting now</Status><Link href="/inventory/count" className={`${btnSecondary} ml-auto`}>Leave</Link></>
              ) : (
                <><span className="text-slate">Not started</span><Link href={`/inventory/count?year-end=${s}`} className={`${btnOutline} ml-auto`}>Start {s}</Link></>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
