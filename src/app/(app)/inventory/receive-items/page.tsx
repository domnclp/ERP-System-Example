import { Suspense } from "react";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { unitChoices } from "@/lib/inventory";
import { loadCategories, loadItems, loadLastPrices, loadReceivers, loadSuppliers } from "../data";
import { ReceiveItemsForm } from "../receive-items-form";

export const metadata: Metadata = {
  title: "Receive Items · Acme Enterprises",
};

export default function ReceiveItemsPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <BackLink href="/inventory">Inventory</BackLink>
      <PageHeader title="Receive Items" sub="Stock bought and delivered to the stockroom." />
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <ReceiveItems />
      </Suspense>
    </div>
  );
}

// INV-5: needs Inventory Create; the write function checks it again.
async function ReceiveItems() {
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view") || !me.can("inventory", "create")) {
    return <EmptyState title="You can't receive items">Ask the Super Admin for Inventory Create if you need it.</EmptyState>;
  }
  const [items, categories, suppliers, employees, lastPrices] = await Promise.all([
    loadItems(), loadCategories(), loadSuppliers(), loadReceivers(), loadLastPrices(),
  ]);
  const active = items.filter((i) => !i.archivedAt);
  return (
    <ReceiveItemsForm
      items={active.map(({ id, label, size, unit, category }) => ({ id, name: label, size, unit, category }))}
      units={unitChoices(active.map((i) => i.unit))}
      categories={categories}
      suppliers={suppliers.filter((s) => !s.archived_at).map((s) => ({ name: s.name, hasAddress: s.address !== null }))}
      employees={employees}
      lastPrices={lastPrices}
      today={todayInManila()}
    />
  );
}
