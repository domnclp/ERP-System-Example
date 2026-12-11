import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { MetaLine } from "@/components/meta-line";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { loadItems } from "../../../data";
import { WriteOffForm } from "../../../write-off-form";

export const metadata: Metadata = {
  title: "Write off · Acme Enterprises",
};

type Props = PageProps<"/inventory/items/[id]/write-off">;

export default function WriteOffPage({ params }: Props) {
  return (
    <div className="mx-auto max-w-3xl">
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <WriteOff params={params} />
      </Suspense>
    </div>
  );
}

// INV-7: write off one active item's damaged stock. Needs Inventory View and Create; the write function checks them again.
async function WriteOff({ params }: Pick<Props, "params">) {
  const [{ id }, me] = await Promise.all([params, getCurrentAdmin()]);
  if (!isId(id)) notFound();
  const backLink = <BackLink href={`/inventory/items/${id}`}>Item</BackLink>;
  if (!me.can("inventory", "view") || !me.can("inventory", "create")) {
    return <>{backLink}<EmptyState title="You can't record write-offs">Ask the Super Admin for Inventory Create if you need it.</EmptyState></>;
  }
  const item = (await loadItems()).find((i) => i.id === id && !i.archivedAt);
  if (!item) notFound();
  return (
    <>
      {backLink}
      <PageHeader title={`Write off ${item.label}`} sub={<MetaLine items={[`${item.stockroom} stockroom`, `${Number(item.balance).toLocaleString("en-US")} ${item.unit} available`]} />} />
      <WriteOffForm item={item.id} unit={item.unit} today={todayInManila()} />
    </>
  );
}
