import { Suspense } from "react";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { loadItems, loadReceivers } from "../data";
import { ReleaseItemsForm } from "../release-items-form";

export const metadata: Metadata = {
  title: "Release Items · Acme Enterprises",
};

export default function ReleaseItemsPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <BackLink href="/inventory">Inventory</BackLink>
      <PageHeader title="Release Items" sub="Stock taken out of one stockroom by an employee." />
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <ReleaseItems />
      </Suspense>
    </div>
  );
}

// INV-6: needs Inventory Create; the write function checks it again.
async function ReleaseItems() {
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view") || !me.can("inventory", "create")) {
    return <EmptyState title="You can't release items">Ask the Super Admin for Inventory Create if you need it.</EmptyState>;
  }
  const [items, employees] = await Promise.all([loadItems(), loadReceivers()]);
  return (
    <ReleaseItemsForm
      items={items.filter((i) => !i.archivedAt).map(({ id, label, size, unit, category, stockroom, balance }) => ({ id, name: label, size, unit, category, stockroom, balance }))}
      employees={employees}
      today={todayInManila()}
    />
  );
}
