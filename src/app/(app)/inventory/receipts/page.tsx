import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, LocalShipping } from "@material-symbols-svg/react/w300";
import { BackLink } from "@/components/back-link";
import { DataTable, type Column } from "@/components/data-table";
import { EmptyState, PageHeader } from "@/components/page-header";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { btnPrimary, card, countChip } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatDate, formatMonthYear, formatStampDate, pickMonth, shiftMonth, todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { formatPeso } from "@/lib/money";
import { comparisonDays, counted, receiptFlags, totalSpent } from "@/lib/receipts";
import { loadAverageStart, loadAveragesBeforeReceipts, loadChanges, loadSuppliers } from "../data";
import { ReceiptList } from "./controls";
import { loadReceipts, loadSpend, loadSupplierTotals } from "./data";
import { ReceiptBand } from "./receipt-band";
import { EditSupplierButton, SupplierArchiveButton } from "./supplier-controls";

export const metadata: Metadata = {
  title: "Receipts · Example ERP",
};

type Props = PageProps<"/inventory/receipts">;
const step = "inline-grid size-10 place-items-center text-slate hover:bg-copy-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-link";
const segment = (on: boolean) =>
  `inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${
    on ? "text-on-navy" : "text-slate hover:text-ink"
  }`;

const SUPPLIER_COLUMNS: Column[] = [
  { key: "name", label: "Supplier", strong: true, link: "href" },
  // Suppliers saved before addresses existed are marked, so someone fills one in.
  { key: "address", label: "Address", sub: "noAddress", subWarn: "noAddress", hide: "md" },
  { key: "receipts", label: "Receipts", kind: "number", align: "right" },
  { key: "spent", label: "Total spent", kind: "money", align: "right" },
  { key: "last", label: "Last receipt", kind: "date", hide: "lg" },
];

export default function ReceiptsPage({ searchParams }: Props) {
  return (
    <>
      <BackLink href="/inventory">Inventory</BackLink>
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <Receipts searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// INV-5: every receipt, a month at a time, or one supplier's over all months; Suppliers is a tab of it.
async function Receipts({ searchParams }: Pick<Props, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock read below is allowed.
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view")) {
    return <EmptyState title="You don't have access to Inventory">Ask the Super Admin if you need it.</EmptyState>;
  }
  const query = await searchParams;
  const suppliers = await loadSuppliers();
  const onSuppliers = query.tab === "suppliers";
  const active = suppliers.filter((s) => !s.archived_at).length;
  const receiveItems = me.can("inventory", "create") ? <Link href="/inventory/receive-items" className={btnPrimary}>Receive Items</Link> : null;
  // The Suppliers tab's Active and Archived sit on this row, so switching tabs doesn't move the list.
  const tabs = (extra?: React.ReactNode) => (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Receipts or suppliers" className="relative isolate inline-flex items-center rounded-md border border-hairline bg-surface p-0.5">
        <Link href="/inventory/receipts" aria-current={onSuppliers ? undefined : "page"} className={segment(!onSuppliers)}>Receipts</Link>
        <Link href="/inventory/receipts?tab=suppliers" aria-current={onSuppliers ? "page" : undefined} className={segment(onSuppliers)}>
          Suppliers <span className={countChip(active, onSuppliers)}>{active}</span>
        </Link>
        <SlidingHighlight name="receipts-tab" className="rounded-[5px] bg-navy-800" />
      </nav>
      {extra}
    </div>
  );
  const sub = "Every delivery we received, with its proof of purchase.";

  if (onSuppliers) {
    const totals = await loadSupplierTotals();
    const archived = query.archived === "1";
    const rows = suppliers.filter((s) => !!s.archived_at === archived).map((s) => {
      const t = totals.get(s.id);
      return {
        id: s.id, name: s.name, href: `/inventory/receipts?supplier=${s.id}`, address: s.address, noAddress: s.address ? null : "No address",
        receipts: t?.receipts ?? 0, spent: t?.spent ?? "0.00", last: t?.last ?? null,
      };
    });
    const view = archived ? "Archived suppliers" : "Active suppliers";
    const counts = [["Active", "/inventory/receipts?tab=suppliers", !archived], ["Archived", "/inventory/receipts?tab=suppliers&archived=1", archived]] as const;
    return (
      <>
        <PageHeader title="Receipts" sub={sub} actions={<div className="flex h-11 items-center">{receiveItems}</div>} />
        {tabs(
          <nav aria-label="Supplier list" className="relative isolate inline-flex items-center rounded-md border border-hairline bg-surface p-0.5">
            {counts.map(([label, href, on]) => (
              <Link key={label} href={href} aria-current={on ? "page" : undefined} className={segment(on)}>
                {label} <span className={countChip(label === "Active" ? active : suppliers.length - active, on)}>{label === "Active" ? active : suppliers.length - active}</span>
              </Link>
            ))}
            <SlidingHighlight name="supplier-list" className="rounded-[5px] bg-navy-800" />
          </nav>,
        )}
        {rows.length ? (
          <DataTable key={view} columns={SUPPLIER_COLUMNS} rows={rows} rowKey="id" searchKeys={["name"]} searchLabel="Search suppliers" noun={["supplier", "suppliers"]} view={view} />
        ) : archived ? (
          <EmptyState title="No archived suppliers">Suppliers you archive show here.</EmptyState>
        ) : (
          <EmptyState title="No suppliers yet">A supplier is added when a receipt names it on Receive Items.</EmptyState>
        )}
      </>
    );
  }

  const today = todayInManila();
  const supplierId = typeof query.supplier === "string" && isId(query.supplier) ? query.supplier : null;
  const supplier = supplierId ? suppliers.find((s) => s.id === supplierId) : null;
  if (supplierId && !supplier) notFound();
  const { month, from, to } = pickMonth(query.month, today);
  const thisMonth = today.slice(0, 7);
  const monthName = formatMonthYear(from);
  const before = comparisonDays(month, today);
  const [receipts, averages, spentBefore, changes, priceStart] = await Promise.all([
    loadReceipts(supplier ? { supplierId: supplier.id, supplier: supplier.name } : { from, to }),
    loadAveragesBeforeReceipts(),
    supplier ? null : loadSpend(before.from, before.to),
    loadChanges(),
    loadAverageStart(),
  ]);
  // INV-5: the averages start from a saved Year-end list, so older receipts get no price check.
  const unchecked = priceStart && receipts.some((r) => r.date <= priceStart.since) ? priceStart.since : null;
  const shownIds = new Set(receipts.map((r) => r.id));
  const hasAddress = new Map(suppliers.map((s) => [s.name, s.address !== null]));
  const rows = receipts.map((r) => ({ ...r, flags: receiptFlags(r, hasAddress.get(r.supplier) ?? true, averages) }));
  // INV-9: the supplier card counts only receipts that aren't cancelled.
  const live = counted(rows);
  const monthHref = (m: string, more = "") => {
    const p = new URLSearchParams(more);
    if (m !== thisMonth) p.set("month", m);
    return p.size ? `/inventory/receipts?${p}` : "/inventory/receipts";
  };
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const supplierIds = new Map(suppliers.map((s) => [s.name, s.id]));
  const beforeLabel = before.wholeMonth
    ? formatMonthYear(before.from).split(" ")[0]
    : `${formatDate(before.from).split(",")[0]}–${Number(before.to.slice(8))}`;

  return (
    <>
      <PageHeader title="Receipts" sub={sub} actions={
        <div className="flex items-center gap-2">
          {supplier ? null : (
            <div className="inline-flex h-11 items-center rounded-md border border-copy-edge bg-surface">
              <Link href={monthHref(prev)} className={`${step} rounded-l-md`} aria-label={`Previous month, ${formatMonthYear(`${prev}-01`)}`}>
                <ChevronLeft width={16} height={16} aria-hidden="true" />
              </Link>
              {/* Wide enough for "September 2026", so the stepper keeps its width. */}
              <span className="w-34 px-1.5 text-center text-sm font-medium text-ink tabular-nums">{monthName}</span>
              <Link href={monthHref(next)} className={`${step} rounded-r-md`} aria-label={`Next month, ${formatMonthYear(`${next}-01`)}`}>
                <ChevronRight width={16} height={16} aria-hidden="true" />
              </Link>
            </div>
          )}
          {receiveItems}
        </div>
      } />
      {tabs()}
      {supplier ? (
        <section aria-labelledby="supplier" className={`${card} mb-4 p-5`}>
          <div className="flex flex-wrap items-start gap-3">
            <LocalShipping width={20} height={20} aria-hidden="true" className="mt-1 text-slate" />
            <div className="mr-auto min-w-0">
              <h2 id="supplier" className="text-lg font-semibold text-ink">{supplier.name}</h2>
              <p className="text-sm text-slate">
                {supplier.address ?? <span className="text-leave-ink">No address</span>}
                {[supplier.phone, supplier.contact_person].filter(Boolean).map((x) => ` · ${x}`)}
              </p>
              {supplier.archived_at ? <p className="text-sm text-slate">Archived {formatStampDate(supplier.archived_at)}. It can&apos;t be picked on Receive Items.</p> : null}
            </div>
            {me.can("inventory", "edit") ? (
              <div className="flex items-start gap-2">
                <EditSupplierButton supplier={supplier} />
                <SupplierArchiveButton id={supplier.id} name={supplier.name} archived={!!supplier.archived_at} />
              </div>
            ) : null}
            <Link href="/inventory/receipts" className="inline-flex h-9 items-center px-2 text-sm text-link hover:underline">All suppliers</Link>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-rule pt-3">
            {([
              ["Receipts", String(live.length)],
              ["Total spent", formatPeso(totalSpent(rows))],
              ["Last receipt", live[0] ? formatDate(live[0].date) : "—"],
            ] as const).map(([k, v]) => (
              <div key={k}><dt className="text-xs text-slate">{k}</dt><dd className="text-sm font-medium text-ink tabular-nums">{v}</dd></div>
            ))}
          </dl>
        </section>
      ) : (
        <ReceiptBand
          monthName={monthName}
          receipts={rows}
          before={spentBefore!}
          beforeLabel={beforeLabel}
          supplierHref={(name) => (supplierIds.has(name) ? `/inventory/receipts?supplier=${supplierIds.get(name)}` : null)}
          flaggedHref={monthHref(month, "check=1")}
        />
      )}
      {unchecked ? (
        <p className="mb-3 text-sm text-slate">Receipts dated on or before {formatDate(unchecked)} aren&apos;t checked for price. Needs a look still flags a missing photo or address.</p>
      ) : null}
      <ReceiptList
        // A new month, supplier or Needs a look link starts the list afresh.
        key={`${supplierId ?? month}-${query.check === "1"}`}
        rows={rows}
        changes={changes.filter((c) => shownIds.has(c.movementId))}
        canChange={me.can("inventory", "edit")}
        suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
        supplierId={supplierId}
        month={supplier || month === thisMonth ? null : month}
        scope={supplier ? `from ${supplier.name}` : `in ${monthName}`}
        initial={{
          q: typeof query.q === "string" ? query.q.trim() : "",
          check: query.check === "1",
          page: Math.max(1, Number.parseInt(typeof query.page === "string" ? query.page : "", 10) || 1),
        }}
      />
    </>
  );
}
