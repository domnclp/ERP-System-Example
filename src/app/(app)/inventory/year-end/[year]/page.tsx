import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { btnOutline, card } from "@/components/ui";
import { Download } from "@material-symbols-svg/react/w300";
import { getCurrentAdmin } from "@/lib/auth";
import { formatStamp } from "@/lib/dates";
import { loadSavedList } from "../data";
import { YearEndTables } from "../year-end-tables";

export const metadata: Metadata = {
  title: "Year-end list · Example ERP",
};

export default function YearEndListPage({ params }: PageProps<"/inventory/year-end/[year]">) {
  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href="/inventory/year-end">Year-end</BackLink>
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <SavedList params={params} />
      </Suspense>
    </div>
  );
}

// INV-20: a saved list never changes. Inventory Export downloads it.
async function SavedList({ params }: Pick<PageProps<"/inventory/year-end/[year]">, "params">) {
  const me = await getCurrentAdmin();
  if (!me.can("inventory", "view")) {
    return <EmptyState title="You can't see inventory">Ask the Super Admin for Inventory View if you need it.</EmptyState>;
  }
  const year = Number((await params).year);
  const list = Number.isInteger(year) ? await loadSavedList(year) : null;
  if (!list) notFound();
  const href = (file: string) => `/inventory/year-end/${year}/export/${file}`;
  return (
    <>
      <PageHeader
        title={`Year-end list · Dec 31, ${year}`}
        sub={`Saved by ${list.savedBy} · ${formatStamp(list.savedAt)}. It never changes.`}
        actions={me.can("inventory", "export") ? (
          <div className="flex gap-2">
            <a href={href("csv")} className={btnOutline}><Download width={16} height={16} aria-hidden="true" />Download CSV</a>
            <a href={href("pdf")} className={btnOutline}><Download width={16} height={16} aria-hidden="true" />Download PDF</a>
          </div>
        ) : null}
      />
      <YearEndTables lines={list.lines} />
    </>
  );
}
