import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { EmptyState } from "@/components/page-header";
import { card, nameLink } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatMonthYear, pickMonth, shiftMonth, todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import type { MovementShow } from "@/lib/inventory";
import { loadMovements, loadSupplierName } from "../data";
import { MovementList } from "./controls";

export const metadata: Metadata = {
  title: "Movements · Acme Enterprises",
};

type Props = PageProps<"/inventory/movements">;
const SHOW: [MovementShow, string][] = [
  ["all", "All movements"], ["received", "Received"], ["released", "Released"], ["returned", "Returns and write-offs"], ["adjusted", "Adjustments"],
];

export default function MovementsPage({ searchParams }: Props) {
  return (
    <>
      <BackLink href="/inventory">Inventory</BackLink>
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <Movements searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// INV-8, INV-15: every item's movement lines in one month, newest first. Read only; each item opens its stock card.
// ?supplier=<id> (See receipts on a supplier page, INV-5) shows that supplier's lines over all months instead.
async function Movements({ searchParams }: Pick<Props, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock read below is allowed.
  const [me, query] = await Promise.all([getCurrentAdmin(), searchParams]);
  if (!me.can("inventory", "view")) {
    return <EmptyState title="You don't have access to Inventory">Ask the Super Admin if you need it.</EmptyState>;
  }
  const today = todayInManila();
  const iso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const [start, end] = [iso(query.from), iso(query.to)];
  const range = start && end && start <= end ? { start, end } : { start: "", end: "" };
  // The dates pick their own month.
  const { month, from, to } = pickMonth(range.start ? range.start.slice(0, 7) : query.month, today);
  const supplierId = typeof query.supplier === "string" && isId(query.supplier) ? query.supplier : null;
  const supplier = supplierId ? await loadSupplierName(supplierId) : null;
  if (supplierId && !supplier) notFound();
  // A supplier only has receipts and returns to supplier.
  const tabs = supplier ? SHOW.filter(([s]) => s === "all" || s === "received" || s === "returned") : SHOW;
  const rows = await loadMovements(supplier ? { supplier } : { from, to });
  const label = (m: string): [string, string] => [m, formatMonthYear(`${m}-01`)];

  return (
    // A new month or supplier starts the list afresh, so the dates it dropped don't come back.
    <MovementList
      key={supplierId ?? month}
      rows={rows}
      tabs={tabs}
      initial={{
        show: tabs.find(([s]) => s === query.show)?.[0] ?? "all",
        q: typeof query.q === "string" ? query.q.trim() : "",
        range,
        page: Math.max(1, Number.parseInt(typeof query.page === "string" ? query.page : "", 10) || 1),
      }}
      month={supplier ? null : { month, thisMonth: today.slice(0, 7), name: formatMonthYear(from), from, to, prev: label(shiftMonth(month, -1)), next: label(shiftMonth(month, 1)) }}
      supplier={supplier}
      supplierId={supplierId}
      today={today}
      sub={supplierId ? (
        <>
          Receipts and returns to supplier from{" "}
          <Link href={`/inventory/suppliers/${supplierId}`} className={nameLink}>{supplier}</Link>, all months.{" "}
          <Link href="/inventory/movements" className={nameLink}>See all movements</Link>
        </>
      ) : undefined}
    />
  );
}
