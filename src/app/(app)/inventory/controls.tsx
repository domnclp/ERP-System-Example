"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Archive, AssignmentTurnedIn, CalendarMonth, LocalShipping, MoreHoriz, SyncAlt } from "@material-symbols-svg/react/w300";
import { DataTable, type Column } from "@/components/data-table";
import { Menu } from "@/components/menu";
import { EmptyState } from "@/components/page-header";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { countChip, menuItem } from "@/components/ui";
import { itemStatus, needsUnitCost } from "@/lib/inventory";
import { categoryColour } from "@/lib/labels";
import type { InventoryItem } from "./data";

type PricedItem = InventoryItem & { averagePrice: string | null; stockValue: string | null };

type Category = { id: string; name: string; stockroom: "Office" | "Materials" };
type StockroomFilter = "All" | "Office" | "Materials";

const ALL = "All";
const STOCKROOMS: StockroomFilter[] = ["All", "Office", "Materials"];

const STOCK_PILLS: Column["pills"] = {
  "In stock": { label: "In stock", tone: "green" },
  "Low stock": { label: "Low stock", tone: "amber" },
  "Out of stock": { label: "Out of stock", tone: "red" },
};

const ALL_COLUMNS: Column[] = [
  { key: "name", label: "Item", strong: true, link: "href" },
  { key: "size", label: "Size" },
  { key: "category", label: "Category", kind: "department", colour: "categoryColour", hide: "md" },
  // INV-12: stock with no average says "No unit cost" in place of the unit.
  { key: "averagePrice", label: "Average unit price", kind: "money", align: "right", sub: "perUnit", subBelow: true, subWarn: "noCost" },
  { key: "balance", label: "Available stock", kind: "number", align: "right" },
  // INV-14: In stock, Low stock or Out of stock as a quiet pill; the filter offers each. Archived items are on Archived items (INV-4).
  { key: "stock", label: "Status", align: "center", kind: "pill", pills: STOCK_PILLS, filled: true, filter: true, filterAll: "All statuses" },
  { key: "stockValue", label: "Stock value", kind: "money", align: "right", strong: true, total: true, hide: "md" },
];

const CATEGORY_COLUMNS = ALL_COLUMNS.filter((c) => c.key !== "category");

// INV-1, INV-10, INV-15, INV-20: Inventory's other pages. Each page checks its own access; the Menu only hides Count without Inventory Create.
export function InventoryMenu({ count }: { count: boolean }) {
  return (
    <Menu label="Menu" icon={<MoreHoriz width={16} height={16} aria-hidden="true" />}>
      <Link href="/inventory/movements" className={menuItem}>
        <SyncAlt width={16} height={16} aria-hidden="true" className="text-slate" />
        Movements
      </Link>
      <Link href="/inventory/receipts" className={menuItem}>
        <LocalShipping width={16} height={16} aria-hidden="true" className="text-slate" />
        Receipts
      </Link>
      <Link href="/inventory/archived" className={menuItem}>
        <Archive width={16} height={16} aria-hidden="true" className="text-slate" />
        Archived items
      </Link>
      <Link href="/inventory/year-end" className={menuItem}>
        <CalendarMonth width={16} height={16} aria-hidden="true" className="text-slate" />
        Year-end
      </Link>
      {count ? (
        <>
          <hr className="my-1 border-rule" />
          <Link href="/inventory/count" className={menuItem}>
            <AssignmentTurnedIn width={16} height={16} aria-hidden="true" className="text-slate" />
            Count
          </Link>
        </>
      ) : null}
    </Menu>
  );
}

// INV-3, INV-4: stockroom switch + underline category tabs above the full-width item table.
export function ItemTable({
  items,
  categories,
  actions,
}: {
  items: PricedItem[];
  categories: Category[];
  // Release Items and Receive Items, at the right of the switch row; on phones on their own line.
  actions?: React.ReactNode;
}) {
  const params = useSearchParams();
  const [stockroom, setStockroom] = useState<StockroomFilter>(() => {
    const sr = params.get("stockroom");
    return sr === "Office" || sr === "Materials" ? sr : ALL;
  });
  const [category, setCategory] = useState(() => {
    const fromUrl = params.get("category");
    if (!fromUrl) return ALL;
    const match = categories.find((c) => c.name === fromUrl);
    if (!match) return ALL;
    const sr = params.get("stockroom");
    return sr && sr !== match.stockroom ? ALL : match.name;
  });
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    if (stockroom === ALL) p.delete("stockroom");
    else p.set("stockroom", stockroom);
    if (category === ALL) p.delete("category");
    else p.set("category", category);
    const qs = p.toString();
    history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
  }, [stockroom, category]);

  const stats = useMemo(() => {
    const byStockroom: Record<StockroomFilter, number> = { All: 0, Office: 0, Materials: 0 };
    for (const item of items) {
      byStockroom.All++;
      byStockroom[item.stockroom]++;
    }
    return { byStockroom };
  }, [items]);

  const visibleCategories = useMemo(
    () => (stockroom === ALL ? categories : categories.filter((c) => c.stockroom === stockroom)),
    [categories, stockroom],
  );

  const inView = items.filter((i) => {
    if (stockroom !== ALL && i.stockroom !== stockroom) return false;
    if (category !== ALL && i.category !== category) return false;
    return true;
  });

  const categoryNames = categories.map((c) => c.name);
  const rows = inView.map((i) => {
    const noCost = needsUnitCost(i.balance, i.averagePrice);
    return {
      stock: itemStatus(i),
      id: i.id,
      name: i.name,
      href: `/inventory/items/${i.id}`,
      size: i.size,
      category: i.category,
      categoryColour: categoryColour(categoryNames, i.category),
      balance: i.balance,
      averagePrice: i.averagePrice,
      perUnit: i.averagePrice ? `per ${i.unit}` : noCost ? "No unit cost" : null,
      noCost,
      stockValue: i.stockValue,
    };
  });

  const isAllCategories = category === ALL;
  const tabOrder = [ALL, ...visibleCategories.map((c) => c.name)];

  function pickStockroom(next: StockroomFilter) {
    setStockroom(next);
    setCategory(ALL);
  }

  // Arrow keys, Home and End move between category tabs (ARIA tabs pattern).
  function onKeyDown(index: number, e: React.KeyboardEvent) {
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabOrder.length - 1 }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    const to = (target + tabOrder.length) % tabOrder.length;
    setCategory(tabOrder[to]);
    tabs.current[to]?.focus();
  }

  const activeCategoryObj = visibleCategories.find((c) => c.name === category);
  const panelLabelId = isAllCategories ? `${id}-all` : `${id}-${activeCategoryObj?.id}`;
  const viewTitle = isAllCategories ? (stockroom === ALL ? "All categories" : `${stockroom} stockroom`) : category;
  const allTabLabel = stockroom === ALL ? "All categories" : `All ${stockroom}`;

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Stockroom" className="relative isolate inline-flex items-center rounded-md border border-hairline bg-surface p-0.5">
            {STOCKROOMS.map((sr) => {
              const on = stockroom === sr;
              return (
                <button
                  key={sr}
                  type="button"
                  aria-pressed={on}
                  onClick={() => pickStockroom(sr)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${
                    on ? "text-on-navy" : "text-slate hover:text-ink"
                  }`}
                >
                  {sr}
                  <span className={countChip(stats.byStockroom[sr], on)}>{stats.byStockroom[sr]}</span>
                </button>
              );
            })}
            <SlidingHighlight className="rounded-[5px] bg-navy-800" />
          </div>
          {actions ? <div className="flex w-full justify-end gap-2 sm:ml-auto sm:w-auto">{actions}</div> : null}
        </div>

        <div role="tablist" aria-label="Categories" className="relative isolate flex flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-hairline">
          <button
            ref={(el) => {
              tabs.current[0] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-all`}
            aria-selected={isAllCategories}
            aria-controls={`${id}-panel`}
            tabIndex={isAllCategories ? 0 : -1}
            onClick={() => setCategory(ALL)}
            onKeyDown={(e) => onKeyDown(0, e)}
            className={`-mb-px inline-flex items-center border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${
              isAllCategories
                ? "border-transparent font-semibold text-ink"
                : "border-transparent font-medium text-slate hover:border-hairline hover:text-ink"
            }`}
          >
            {allTabLabel}
          </button>

          {visibleCategories.map((c, idx) => {
            const tabIndex = idx + 1;
            const on = category === c.name;
            return (
              <button
                key={c.id}
                ref={(el) => {
                  tabs.current[tabIndex] = el;
                }}
                type="button"
                role="tab"
                id={`${id}-${c.id}`}
                aria-selected={on}
                aria-controls={`${id}-panel`}
                tabIndex={on ? 0 : -1}
                onClick={() => setCategory(c.name)}
                onKeyDown={(e) => onKeyDown(tabIndex, e)}
                className={`-mb-px inline-flex items-center border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${
                  on
                    ? "border-transparent font-semibold text-ink"
                    : "border-transparent font-medium text-slate hover:border-hairline hover:text-ink"
                }`}
              >
                {c.name}
              </button>
            );
          })}
          <SlidingHighlight bar className="bg-navy-800" />
        </div>
      </div>

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={panelLabelId}>
        {rows.length ? (
          <DataTable
            key={`${stockroom}-${category}`}
            columns={isAllCategories ? ALL_COLUMNS : CATEGORY_COLUMNS}
            details={isAllCategories ? ["category", "stockValue"] : ["stockValue"]}
            rows={rows}
            rowKey="id"
            searchKeys={isAllCategories ? ["name", "size", "category"] : ["name", "size"]}
            searchLabel={isAllCategories ? "Search by name, size or category" : "Search by name or size"}
            noun={["item", "items"]}
            view={viewTitle}
            pageSize={15}
          />
        ) : (
          <EmptyState title={`No items in ${viewTitle} yet`}>Items show here once they&apos;re received.</EmptyState>
        )}
      </div>
    </div>
  );
}
