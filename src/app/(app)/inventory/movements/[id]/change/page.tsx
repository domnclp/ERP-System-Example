import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { MetaLine } from "@/components/meta-line";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatDate, formatStampDate, todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { changeable } from "@/lib/inventory";
import { ChangeMovementForm } from "../../../change-movement-form";
import { ChangeReceiptForm } from "../../../change-receipt-form";
import { loadItems, loadMovementToChange, loadReceivers, loadSuppliers } from "../../../data";

export const metadata: Metadata = {
  title: "Change movement · Acme Enterprises",
};

type Props = PageProps<"/inventory/movements/[id]/change">;

export default function ChangeMovementPage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto max-w-6xl">
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <ChangeMovement params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// INV-9: Change, opened from a stock card row (?item=) or a receipt's View on Receipts.
// Needs Inventory Edit; the write function checks it again.
async function ChangeMovement({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ id }, { item }, me] = await Promise.all([params, searchParams, getCurrentAdmin()]);
  const fromItem = typeof item === "string" && isId(item) ? item : null;
  if (!me.can("inventory", "view") || !me.can("inventory", "edit")) {
    return (
      <>
        <BackLink href={fromItem ? `/inventory/items/${fromItem}` : "/inventory/receipts"}>{fromItem ? "Item" : "Receipts"}</BackLink>
        <EmptyState title="You can't change movements">Ask the Super Admin for Inventory Edit if you need it.</EmptyState>
      </>
    );
  }
  const movement = isId(id) ? await loadMovementToChange(id) : null;
  if (!movement || !changeable(movement.kind)) notFound();
  // Back to the stock card it came from, or to the movement's month on Receipts or Movements.
  const month = movement.movedOn.slice(0, 7);
  const back = fromItem ? { href: `/inventory/items/${fromItem}`, label: "Item" }
    : movement.kind === "Receipt" ? { href: `/inventory/receipts?month=${month}`, label: "Receipts" }
    : { href: `/inventory/movements?month=${month}`, label: "Movements" };
  const backLink = <BackLink href={back.href}>{back.label}</BackLink>;
  const lockedOn = movement.lockedAt && formatStampDate(movement.lockedAt);
  const lines = movement.lines.map((l) => ({ ...l, lockedOn: l.lockedAt && formatStampDate(l.lockedAt) }));
  // INV-9: a line moves to an active item: any for a receipt, one in its stockroom for a release. A line's own
  // item stays on the list even when archived, so an unchanged line saves.
  const onLines = new Set(lines.map((l) => l.itemId));
  const pickable = (all: Awaited<ReturnType<typeof loadItems>>) => all
    .filter((i) => onLines.has(i.id) || (!i.archivedAt && (movement.kind === "Receipt" || i.stockroom === movement.stockroom)))
    .map((i) => ({ id: i.id, label: i.label, unit: i.unit, hint: `${i.category} · ${i.unit}` }));
  if (movement.kind !== "Receipt") {
    const release = movement.kind === "Release";
    const [employees, items] = release ? await Promise.all([loadReceivers(), loadItems()]) : [[], []];
    return (
      <>
        {backLink}
        <PageHeader title={`Change ${movement.kind.toLowerCase()}`}
          sub={<MetaLine items={[`${movement.kind} on ${formatDate(movement.movedOn)}`, movement.stockroom && `${movement.stockroom} stockroom`]} />} />
        {/* shortcut: an employee who has since left shows blank, though the saved one is kept; list them if that comes up. */}
        <ChangeMovementForm movement={{ ...movement, lines }} lockedOn={lockedOn} items={pickable(items)} employees={employees}
          today={todayInManila()} back={back.href} />
      </>
    );
  }
  const [suppliers, employees, items] = await Promise.all([loadSuppliers(), loadReceivers(), loadItems()]);
  const supplier = suppliers.find((s) => s.id === movement.supplierId)?.name ?? "—";
  return (
    <>
      {backLink}
      <PageHeader title="Change receipt" sub={<MetaLine items={[`Receipt on ${formatDate(movement.movedOn)}`, supplier, `${movement.proofKind} ${movement.proofNumber}`]} />} />
      <ChangeReceiptForm
        receipt={{ ...movement, lines }}
        lockedOn={lockedOn}
        items={pickable(items)}
        // The receipt's own supplier stays on the list even when archived, so an unchanged one saves.
        suppliers={suppliers.filter((s) => !s.archived_at || s.id === movement.supplierId).map((s) => ({ id: s.id, name: s.name }))}
        // shortcut: a receiver or rider who has since left shows blank, though the saved one is kept; list them if that comes up.
        employees={employees}
        today={todayInManila()}
        back={back.href}
      />
    </>
  );
}
