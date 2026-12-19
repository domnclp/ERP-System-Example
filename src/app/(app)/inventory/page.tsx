import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AddCircle, DoNotDisturbOn, Package2 } from "@material-symbols-svg/react/w300";
import { EmptyState, PageHeader } from "@/components/page-header";
import { btnOutline, btnPrimary, card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { stockValue } from "@/lib/inventory";
import { loadAveragePrices, loadCategories, loadItems, loadMonthEndValues } from "./data";
import { loadWaitingCounts } from "./waiting-counts/data";
import { InventoryMenu, ItemTable } from "./controls";
import { InventoryBand } from "./inventory-band";

export const metadata: Metadata = {
  title: "Inventory · Example ERP",
};

// Material Symbols has no box-plus or box-minus, so AddCircle or DoNotDisturbOn sits on the box's corner.
// The circle's fill follows the button's background (bg-inherit), so it cuts the box line, hover included.
function BoxIcon({ sign }: { sign: "plus" | "minus" }) {
  const Sign = sign === "plus" ? AddCircle : DoNotDisturbOn;
  return (
    <span aria-hidden="true" className="relative inline-block size-4 bg-inherit">
      <Package2 width={16} height={16} />
      {/* strokeWidth 2 at 11px draws the same line as 1.5 at 16px. */}
      <Sign width={11} height={11} strokeWidth={2} className="absolute -right-1 -bottom-1 rounded-full bg-inherit" />
    </span>
  );
}

export default function InventoryPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Inventory" />
          <div className="space-y-4">
            <div className="h-56" />
            <div className={`${card} h-96`} />
          </div>
        </>
      }
    >
      <Inventory />
    </Suspense>
  );
}

// INV-1, INV-3, INV-4: items with their size, average unit price, available stock and stock value, one category at a time.
async function Inventory() {
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view")) {
    return (
      <>
        <PageHeader title="Inventory" />
        <EmptyState title="You don't have access to Inventory">Ask the Super Admin if you need it.</EmptyState>
      </>
    );
  }

  const [all, categories, averages, waiting] = await Promise.all([
    loadItems(), loadCategories(), loadAveragePrices(), me.can("inventory", "approve") ? loadWaitingCounts() : null,
  ]);
  // Archived items too: their past stock counts in past months.
  const months = await loadMonthEndValues(new Map(all.map((i) => [i.id, i.stockroom])));
  // INV-1: an item with no average (no priced stock) shows "—" and adds nothing to the stock value total.
  // INV-4: archived items are on Archived items, never the cards or the table.
  const items = all.filter((i) => !i.archivedAt).map((i) => {
    const average = averages.get(i.id);
    return { ...i, averagePrice: average?.toFixed() ?? null, stockValue: average ? stockValue(i.balance, average) : null };
  });
  const canCreate = me.can("inventory", "create");
  const receive = <Link href="/inventory/receive-items" className={btnPrimary}><BoxIcon sign="plus" /> Receive Items</Link>;

  return (
    <>
      <PageHeader title="Inventory" actions={<InventoryMenu count={canCreate} />} />
      {items.length ? (
        <>
          <InventoryBand items={items} months={months} waiting={waiting} averages={averages} />
          <ItemTable
            items={items}
            categories={categories}
            actions={canCreate ? (
              <>
                <Link href="/inventory/release-items" className={btnOutline}><BoxIcon sign="minus" /> Release Items</Link>
                {receive}
              </>
            ) : null}
          />
        </>
      ) : (
        <EmptyState title="No items yet">
          {canCreate ? (
            <>
              Items show here once they&apos;re added. Receive Items adds them.
              <span className="mt-3 block">{receive}</span>
            </>
          ) : <>Items show here once they&apos;re added.</>}
        </EmptyState>
      )}
    </>
  );
}
