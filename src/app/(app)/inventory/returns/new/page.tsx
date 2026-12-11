import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { MetaLine } from "@/components/meta-line";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatDate, todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { loadReturnSource } from "../../data";
import { ReturnForm } from "../../return-form";

export const metadata: Metadata = {
  title: "Return · Acme Enterprises",
};

type Props = PageProps<"/inventory/returns/new">;

export default function NewReturnPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-3xl">
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <NewReturn searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// INV-7: a return to supplier from its receipt, or a return from job from its release,
// opened from a stock card row. Needs Inventory Create; the write function checks it again.
async function NewReturn({ searchParams }: Pick<Props, "searchParams">) {
  const [{ movement, item }, me] = await Promise.all([searchParams, getCurrentAdmin()]);
  const clicked = typeof item === "string" && isId(item) ? item : null;
  const backLink = clicked ? <BackLink href={`/inventory/items/${clicked}`}>Item</BackLink> : <BackLink href="/inventory">Inventory</BackLink>;
  if (!me.can("inventory", "view") || !me.can("inventory", "create")) {
    return <>{backLink}<EmptyState title="You can't record returns">Ask the Super Admin for Inventory Create if you need it.</EmptyState></>;
  }
  const source = typeof movement === "string" && isId(movement) ? await loadReturnSource(movement) : null;
  if (!source) notFound();
  const toSupplier = source.kind === "Receipt";
  const from = toSupplier
    ? [`Receipt on ${formatDate(source.movedOn)}`, source.supplier ?? "—", `${source.proofKind} ${source.proofNumber}`]
    : [`Release on ${formatDate(source.movedOn)}`, source.jobOrder ? `Job order ${source.jobOrder}` : "Office use"];
  return (
    <>
      {backLink}
      <PageHeader title={toSupplier ? "Return to supplier" : "Return from job"} sub={<MetaLine items={from} />} />
      <ReturnForm source={{ id: source.id, kind: source.kind }} lines={source.lines} clicked={clicked} today={todayInManila()} />
    </>
  );
}
