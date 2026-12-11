import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { tableOn, type Agency } from "@/lib/contributions";
import { formatDate, todayInManila } from "@/lib/dates";
import { firstUse, TABLE_LABELS, taxKindOf, typedContributionRows, typedWithholdingRows } from "@/lib/table-rows";
import { withholdingOn } from "@/lib/withholding";
import { saveTableVersion, type TableKind } from "../../deduction-actions";
import { loadApprovedCutoffs, loadContributionTables, loadWithholdingTables } from "../../payslips";
import { TableForm } from "./table-form";

export const metadata: Metadata = {
  title: "Deduction table · Acme Enterprises",
};

export default function TablePage({ params, searchParams }: PageProps<"/payroll/deductions/[table]">) {
  return (
    <div className="max-w-5xl">
      <BackLink href="/payroll/deductions">Deductions</BackLink>
      <Suspense fallback={<div className={`${card} h-96`} />}>
        <Editor params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// ?version=<id> fixes that version; without it, a new version starting from a
// copy of the rows in force today.
async function Editor({ params, searchParams }: PageProps<"/payroll/deductions/[table]">) {
  const [{ table }, query] = await Promise.all([params, searchParams]);
  if (!(table in TABLE_LABELS)) notFound();
  const kind = table as TableKind;
  const versionId = typeof query.version === "string" ? query.version : null;

  const me = await getCurrentAdmin();
  if (!me.can("payroll", "edit")) {
    return <EmptyState title="You can view these tables, not change them">Changing a deduction table needs the Payroll Edit permission.</EmptyState>;
  }
  const taxKind = taxKindOf(kind);
  const taxTable = taxKind !== null;
  const [contributions, withholding, approved] = await Promise.all([
    loadContributionTables(),
    loadWithholdingTables(taxKind ?? "semi_monthly"),
    loadApprovedCutoffs(),
  ]);
  const today = todayInManila();
  const label = TABLE_LABELS[kind];

  const versions = taxTable ? withholding : contributions.filter((t) => t.agency === kind);
  const version = versionId ? versions.find((v) => v.id === versionId) : null;
  if (versionId && !version) notFound();
  const used = version
    ? taxTable
      ? firstUse(version, approved.withholding, (d) => withholdingOn(d, withholding))
      : firstUse(version, approved.contributions, (d) => tableOn(d, kind as Agency, contributions))
    : null;
  if (version && used) {
    return (
      <EmptyState title="This version is locked">
        The approved cutoff ending {formatDate(used)} used it, so it can&apos;t change. Add a new version instead.
      </EmptyState>
    );
  }

  const start = version ?? (taxTable ? withholdingOn(today, withholding) : tableOn(today, kind as Agency, contributions));
  const rows = !start ? [] : taxTable ? typedWithholdingRows(withholding.find((t) => t === start)!.rows) : typedContributionRows(contributions.find((t) => t === start)!.rows);

  return (
    <>
      <PageHeader
        title={version ? `${label} table from ${formatDate(version.effectiveDate)}` : `New ${label} table`}
        sub={
          version
            ? "No approved cutoff has used this version yet, so you can fix it in place."
            : "A new version applies from its start date; earlier cutoffs keep the version they used. It starts as a copy of the rows in force today."
        }
      />
      <TableForm
        action={saveTableVersion.bind(null, kind, version?.id ?? null)}
        withholding={taxTable}
        effectiveDate={version?.effectiveDate ?? ""}
        rows={rows}
        today={today}
      />
    </>
  );
}
