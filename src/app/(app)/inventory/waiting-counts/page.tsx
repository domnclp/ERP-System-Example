import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card, nameLink, td, th } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatStamp } from "@/lib/dates";
import { countDifference, isLargeDrop } from "@/lib/inventory";
import { DecideButtons } from "./controls";
import { loadWaitingCounts } from "./data";

export const metadata: Metadata = {
  title: "Waiting counts · Acme Enterprises",
};

const quantity = (value: string, unit: string) => `${Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit}`;

export default function WaitingCountsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href="/inventory">Inventory</BackLink>
      <PageHeader title="Waiting counts" sub="Approve to make the adjustment. Refuse to change nothing, so the item can be counted again." />
      <Suspense fallback={<div className={`${card} h-64`} />}>
        <WaitingCounts />
      </Suspense>
    </div>
  );
}

// INV-11: needs Inventory Approve; the decide function checks it again.
async function WaitingCounts() {
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view") || !me.can("inventory", "approve")) {
    return <EmptyState title="You can't decide counts">Ask the Super Admin for Inventory Approve if you need it.</EmptyState>;
  }
  const counts = await loadWaitingCounts();
  if (!counts.length) return <EmptyState title="No counts waiting.">Counts with a big difference show here.</EmptyState>;

  return (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-hairline">
            <th scope="col" className={th}>Item</th>
            <th scope="col" className={`${th} max-sm:hidden`}>Available</th>
            <th scope="col" className={th}>Counted</th>
            <th scope="col" className={th}>Difference</th>
            <th scope="col" className={`${th} max-md:hidden`}>Counted by</th>
            <th scope="col" className={`${th} text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {counts.map((c) => {
            const difference = countDifference(c.counted, c.balance, c.unit);
            return (
              <tr key={c.id} className="border-b border-rule last:border-0">
                <th scope="row" className={`${td} text-left align-middle font-medium`}>
                  <Link href={`/inventory/items/${c.itemId}`} className={nameLink}>{c.item}</Link>
                </th>
                <td className={`${td} align-middle text-slate tabular-nums max-sm:hidden`}>{quantity(c.balance, c.unit)}</td>
                <td className={`${td} align-middle font-medium text-ink tabular-nums`}>{quantity(c.counted, c.unit)}</td>
                <td className={`${td} align-middle whitespace-nowrap`}>
                  <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${difference.startsWith("−") ? "border-danger/25 bg-danger-bg text-danger" : "border-pay-net/25 bg-pay-net/10 text-pay-net"}`}>
                    {difference}
                  </span>
                  {isLargeDrop(c.counted, c.balance) ? (
                    <span className="ml-2 inline-flex items-center gap-1.5 text-xs font-medium text-danger">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-danger" />Large drop
                    </span>
                  ) : null}
                </td>
                <td className={`${td} align-middle text-slate max-md:hidden`}>
                  <span className="text-ink">{c.countedBy}</span>
                  <span className="block text-xs">{formatStamp(c.countedAt)}</span>
                </td>
                <td className={`${td} align-middle`}>
                  {/* INV-11: the database refuses a decision on your own count too. */}
                  {c.countedById === me.userId
                    ? <p className="text-right text-xs text-slate">You counted this. Someone else decides it.</p>
                    : <DecideButtons id={c.id} item={c.item} />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
