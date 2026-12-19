import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Delete, Edit, Image as ImageIcon, Undo } from "@material-symbols-svg/react/w300";
import { BackLink } from "@/components/back-link";
import { MetaLine } from "@/components/meta-line";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status } from "@/components/status";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { btnOutline, card, countChip, cardTd as td, cardTh as th, rowIcon } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatDate, formatStamp, formatStampDate, todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { averageAt, movementDetails, returnable, rowActions, showsKind, stockCard, stockMark, stockValue, unitChoices, unitPrice, type MovementShow, movingAverages, needsUnitCost, priceChart } from "@/lib/inventory";
import { formatPeso } from "@/lib/money";
import { CancelMovementButton, ChangedMark } from "../../change-controls";
import { loadCategories, loadChanges, loadClosedThrough, loadFirstCount, loadItems, loadStockCard } from "../../data";
import { ArchiveItemButton, EditItemButton, FigureForm } from "./controls";
import { PriceChart } from "./price-chart";

export const metadata: Metadata = {
  title: "Item · Example ERP",
};

// The same number format as the Inventory screen's table.
const amount = (q: string) => Number(q).toLocaleString("en-US");

type Props = PageProps<"/inventory/items/[id]">;
type Show = Exclude<MovementShow, "adjusted">;
const SHOW: [Show, string][] = [["all", "All movements"], ["received", "Received"], ["released", "Released"], ["returned", "Returns and write-offs"]];
const NONE: Record<Show, string> = {
  all: "No receipts or releases yet.", received: "No receipts yet.", released: "No releases yet.", returned: "No returns or write-offs yet.",
};

export default function ItemPage({ params, searchParams }: Props) {
  return (
    <>
      <BackLink href="/inventory">Inventory</BackLink>
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <Item params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// INV-1, INV-8, INV-14: an item's figures and reorder level, then its stock card, newest first.
// With Inventory Edit, Edit fixes the name, size, category and unit (INV-4); a receipt row's Change opens its own page, and a row's Cancel asks for a reason (INV-9).
async function Item({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ id }, { show: asked }, me] = await Promise.all([params, searchParams, getCurrentAdmin()]);
  if (!me.can("inventory", "view")) {
    return <EmptyState title="You don't have access to Inventory">Ask the Super Admin if you need it.</EmptyState>;
  }
  if (!isId(id)) notFound();
  const canEdit = me.can("inventory", "edit");
  const canArchive = me.can("inventory", "delete");
  const [items, lines, changes, categories, firstCount, closedThrough] = await Promise.all([
    loadItems(), loadStockCard(id), loadChanges(id), canEdit ? loadCategories() : [], canEdit ? loadFirstCount(id) : null, loadClosedThrough(),
  ]);
  const item = items.find((i) => i.id === id);
  if (!item) notFound();
  // INV-4: an archived item's page stays readable, with no Edit, Write off, Return, Change or Cancel.
  const canChange = canEdit && !item.archivedAt;

  // INV-1: the moving weighted average over the item's lines, the same as the Inventory screen.
  const { average } = averageAt(movingAverages(lines));
  const chart = priceChart(lines, todayInManila());
  const all = stockCard(lines).toReversed();
  const show = SHOW.find(([s]) => s === asked)?.[0] ?? "all";
  const out = (q: string) => q.startsWith("-");
  // INV-8: filtered by kind; adjustments show under All movements only.
  const shown = Object.fromEntries(SHOW.map(([s]) => [s, all.filter((l) => showsKind(s, l.kind))])) as Record<Show, typeof all>;
  const rows = shown[show];

  // INV-7: what each receipt or release on the card has left to return. Every line here is
  // this item, so returnable is keyed by the movement. Quantities lose their sign; cancelled lines count for nothing.
  const canReturn = me.can("inventory", "create") && !item.archivedAt;
  const unsigned = (q: string) => q.replace("-", "");
  const live = lines.filter((l) => !l.cancelled);
  const left = new Map(returnable(
    live.filter((l) => l.kind === "Receipt" || l.kind === "Release").map((l) => ({ itemId: l.movementId, quantity: unsigned(l.quantity) })),
    live.flatMap((l) => (l.linkedId ? [{ itemId: l.linkedId, quantity: unsigned(l.quantity) }] : [])),
  ).map((m) => [m.itemId, m.left]));
  // INV-9: Change and Cancel with Inventory Edit, and the Changed mark on a row whose movement or line was changed.
  const changesOf = (l: { id: string; movementId: string }) => changes.filter((c) => c.movementId === l.movementId && (c.lineId === null || c.lineId === l.id));

  // INV-4: the first count, or a release that isn't cancelled, locks the unit and the other stockroom's categories.
  const locked = firstCount ? `Locked by the count on ${formatStampDate(firstCount)}.`
    : lines.some((l) => l.kind === "Release" && !l.cancelled) ? "Locked by a release." : null;
  const mark = item.archivedAt ? null : stockMark(item.balance, item.reorderLevel);
  const canSetLevel = me.can("inventory", "approve") && !item.archivedAt;
  const levelText = <span className="text-xl font-semibold text-ink tabular-nums">{item.reorderLevel === null ? "Not set" : `${amount(item.reorderLevel)} ${item.unit}`}</span>;
  const figures: [string, string][] = [
    ["Available stock", `${amount(item.balance)} ${item.unit}`],
    ["Average unit price", average ? `${formatPeso(average.toFixed())} / ${item.unit}` : "—"],
    ["Stock value", average ? formatPeso(stockValue(item.balance, average)) : "—"],
  ];
  // INV-12: the opening balance's unit cost, set or changed with Inventory Edit until the item has a receipt that isn't cancelled.
  const opening = lines.find((l) => l.kind === "Adjustment" && l.reason === "Opening balance" && !l.cancelled);
  const canSetCost = canChange && !lines.some((l) => l.kind === "Receipt" && !l.cancelled);
  const costText = <span className="text-xl font-semibold text-ink tabular-nums">{opening?.lineTotal ? `${formatPeso(unitPrice(opening.lineTotal, opening.quantity))} / ${item.unit}` : "Not set"}</span>;
  const noCost = !item.archivedAt && needsUnitCost(item.balance, average);

  return (
    <>
      <PageHeader title={item.label}
        sub={<MetaLine items={[item.archivedAt ? <Status tone="grey">Archived</Status> : null, item.category, `${item.stockroom} stockroom`, `Counted in ${item.unit}`]} />}
        actions={
          <>
            {canChange ? <EditItemButton item={item} categories={categories} units={unitChoices(items.map((i) => i.unit))} locked={locked} /> : null}
            {me.can("inventory", "create") && !item.archivedAt ? <Link href={`/inventory/items/${id}/write-off`} className={btnOutline}><Delete width={16} height={16} aria-hidden="true" /> Write off</Link> : null}
            {canArchive ? <ArchiveItemButton id={id} label={item.label} archived={!!item.archivedAt} /> : null}
          </>
        } />
      <dl className={`mb-6 grid gap-4 sm:grid-cols-2 ${opening ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
        {figures.map(([label, value], i) => (
          <div key={label} className={`${card} px-5 py-4`}>
            <dt className="text-sm font-semibold text-ink">{label}</dt>
            <dd className={`mt-2 tabular-nums ${i === 0 ? "font-display text-3xl font-extrabold text-heading" : "text-xl font-semibold text-ink"}`}>{value}</dd>
            {i === 0 && mark ? <dd className="mt-1"><Status tone={mark === "Out of stock" ? "red" : "amber"}>{mark}</Status></dd> : null}
            {i === 1 && noCost ? <dd className="mt-1"><Status tone="amber">No unit cost</Status></dd> : null}
          </div>
        ))}
        <div className={`${card} px-5 py-4`}>
          <dt className="text-sm font-semibold text-ink">Reorder level</dt>
          <dd className="mt-2">
            {canSetLevel ? <FigureForm id={id} figure="level" value={item.reorderLevel} unit={item.unit}>{levelText}</FigureForm> : levelText}
          </dd>
        </div>
        {opening ? (
          <div className={`${card} px-5 py-4`}>
            <dt className="text-sm font-semibold text-ink">Opening unit cost</dt>
            <dd className="mt-2">
              {canSetCost ? (
                <FigureForm id={id} figure="cost" value={opening.lineTotal && unitPrice(opening.lineTotal, opening.quantity)} unit={item.unit}>{costText}</FigureForm>
              ) : costText}
            </dd>
          </div>
        ) : null}
      </dl>

      {chart ? <PriceChart chart={chart} unit={item.unit} /> : null}

      <section aria-labelledby="stock-card" className={card}>
        <div className="flex flex-wrap items-center gap-1 border-b border-hairline py-3 pr-3 pl-5">
          <h2 id="stock-card" className="mr-2 text-base font-semibold text-ink">Stock card</h2>
          <p className="mr-auto px-2 text-sm text-slate tabular-nums">{rows.length} {rows.length === 1 ? "movement" : "movements"}</p>
          <nav aria-label="Show" className="relative isolate flex flex-wrap gap-1">
            {SHOW.map(([s, label]) => (
              <Link key={s} href={s === "all" ? `/inventory/items/${id}` : `/inventory/items/${id}?show=${s}`} replace scroll={false} aria-current={s === show ? "true" : undefined}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm transition-colors ${s === show ? "font-medium text-on-navy" : "text-slate hover:bg-copy-2 hover:text-ink"}`}>
                {label} <span className={countChip(shown[s].length, s === show)}>{shown[s].length}</span>
              </Link>
            ))}
            <SlidingHighlight name="stock-card-show" className="rounded-md bg-navy-800" />
          </nav>
        </div>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline">
                  <th scope="col" className={th}>Date</th>
                  <th scope="col" className={th}>Supplier or job order</th>
                  <th scope="col" className={`${th} text-right`}>Change</th>
                  <th scope="col" className={`${th} text-right`}>Balance after</th>
                  <th scope="col" className={`${th} text-right`}>Unit price</th>
                  <th scope="col" className={th}>Recorded by</th>
                  <th scope="col" className={`${th} w-36 text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => {
                  const rowChanges = changesOf(l);
                  const what = `the ${l.kind.toLowerCase()} on ${formatDate(l.movedOn)}`;
                  const offers = rowActions({ ...l, left: left.get(l.movementId) ?? "0", closed: !!closedThrough && l.movedOn <= closedThrough });
                  // INV-8: a cancelled row stays, struck through, with its reason, who and when, and no balance.
                  const struck = l.cancelled ? "line-through" : "";
                  return (
                  <tr key={l.id} className="border-b border-rule last:border-0 hover:bg-copy-2">
                    <td className={`${td} tabular-nums`}>{formatDate(l.movedOn)}</td>
                    <td className={`${td} text-slate`}>
                      <span className={struck}>{showsKind("returned", l.kind) ? `${l.kind} · ${movementDetails(l)}` : movementDetails(l)}</span>
                      {rowChanges.length ? <ChangedMark changes={rowChanges} what={what} /> : null}
                      {l.cancelled ? (
                        <>
                          <span className="ml-2"><Status tone="grey">Cancelled</Status></span>
                          <span className="block text-xs">{l.cancelReason} · {l.cancelledBy ?? "Someone no longer here"} · {formatStamp(l.cancelledAt!)}</span>
                        </>
                      ) : null}
                    </td>
                    <td className={`${td} text-right tabular-nums ${l.cancelled ? "text-slate" : out(l.quantity) ? "text-danger" : "text-ink"}`}>
                      <span className={struck}>{out(l.quantity) ? `−${amount(l.quantity.slice(1))}` : `+${amount(l.quantity)}`}</span> <span className="text-slate">{item.unit}</span>
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{l.balance === null ? <span className="text-slate">—</span> : amount(l.balance)}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      {l.lineTotal ? formatPeso(unitPrice(l.lineTotal, l.quantity)) : <span className="text-slate">—</span>}
                    </td>
                    <td className={td}>{l.employee ?? "—"}</td>
                    <td className={`${td} py-0 text-right`}>
                      <span className="inline-flex gap-0.5">
                        {l.photoPath ? (
                          <a href={`/inventory/files/${l.photoPath}`} target="_blank" rel="noopener" title="Photo" className={rowIcon}
                            aria-label={`Photo of ${what}`}>
                            <ImageIcon width={16} height={16} aria-hidden="true" />
                          </a>
                        ) : null}
                        {/* A row with nothing to return keeps the space, so every Photo stays in one line. */}
                        {canReturn ? offers.return ? (
                          <Link href={`/inventory/returns/new?movement=${l.movementId}&item=${id}`} title="Return" className={rowIcon}
                            aria-label={`Return stock from ${what}`}>
                            <Undo width={16} height={16} aria-hidden="true" />
                          </Link>
                        ) : <span className="size-8" /> : null}
                        {canChange ? offers.change ? (
                          <Link href={`/inventory/movements/${l.movementId}/change?item=${id}`} title="Change" className={rowIcon} aria-label={`Change ${what}`}>
                            <Edit width={16} height={16} aria-hidden="true" />
                          </Link>
                        ) : <span className="size-8" /> : null}
                        {canChange ? offers.cancel ? <CancelMovementButton id={l.movementId} kind={l.kind} what={what} /> : <span className="size-8" /> : null}
                      </span>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState flat title={NONE[show]} />
        )}
      </section>
    </>
  );
}
