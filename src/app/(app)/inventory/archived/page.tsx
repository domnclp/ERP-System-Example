import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { btnRow, card, nameLink, td, th } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatStampDate } from "@/lib/dates";
import { loadItems, loadUsedItems } from "../data";
import { ArchiveItemButton, DeleteItemButton } from "../items/[id]/controls";

export const metadata: Metadata = {
  title: "Archived items · Acme Enterprises",
};

export default function ArchivedItemsPage() {
  return (
    <>
      <BackLink href="/inventory">Inventory</BackLink>
      <PageHeader title="Archived items" sub="Not on the item list, the pickers or Count. Their pages and stock cards are kept." />
      <Suspense fallback={<div className={`${card} h-40`} />}>
        <ArchivedTable />
      </Suspense>
    </>
  );
}

// INV-4, REC-1: archived items with Restore, and Delete for one on no movement line and no count.
// Delete is offered only here.
async function ArchivedTable() {
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view")) {
    return <EmptyState title="You don't have access to Inventory">Ask the Super Admin if you need it.</EmptyState>;
  }
  const archived = (await loadItems()).filter((i) => i.archivedAt).sort((a, b) => b.archivedAt!.localeCompare(a.archivedAt!));
  if (!archived.length) {
    return <EmptyState title="No archived items">Items you archive show here.</EmptyState>;
  }
  const canArchive = me.can("inventory", "delete");
  const used = canArchive ? await loadUsedItems(archived.map((i) => i.id)) : new Set<string>();

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-hairline">
          <tr>
            <th scope="col" className={th}>Item</th>
            <th scope="col" className={th}>Category</th>
            <th scope="col" className={th}>Stockroom</th>
            <th scope="col" className={`${th} text-right`}>Archived</th>
            {canArchive ? <th scope="col" className={th}><span className="sr-only">Actions</span></th> : null}
          </tr>
        </thead>
        <tbody>
          {archived.map((i) => (
            <tr key={i.id} className="border-b border-rule">
              <th scope="row" className={`${td} font-normal`}>
                <Link href={`/inventory/items/${i.id}`} className={nameLink}>{i.label}</Link>
              </th>
              <td className={td}>{i.category}</td>
              <td className={td}>{i.stockroom}</td>
              <td className={`${td} text-right text-slate tabular-nums`}>{formatStampDate(i.archivedAt!)}</td>
              {canArchive ? (
                <td className={`${td} text-right whitespace-nowrap`}>
                  {used.has(i.id) ? null : <DeleteItemButton id={i.id} label={i.label} />}
                  <ArchiveItemButton id={i.id} label={i.label} archived className={btnRow} />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
