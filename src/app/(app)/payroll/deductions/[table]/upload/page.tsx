import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { TABLE_LABELS, taxKindOf } from "@/lib/table-rows";
import { saveTableVersion, type TableKind } from "../../../deduction-actions";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = {
  title: "Upload a table · Acme Enterprises",
};

export default function UploadPage({ params }: PageProps<"/payroll/deductions/[table]/upload">) {
  return (
    <div className="max-w-5xl">
      <BackLink href="/payroll/deductions">Deductions</BackLink>
      <Suspense fallback={<div className={`${card} h-72`} />}>
        <Upload params={params} />
      </Suspense>
    </div>
  );
}

async function Upload({ params }: Pick<PageProps<"/payroll/deductions/[table]/upload">, "params">) {
  const { table } = await params;
  if (!(table in TABLE_LABELS)) notFound();
  const kind = table as TableKind;
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "edit")) {
    return <EmptyState title="You can view these tables, not change them">Uploading a deduction table needs the Payroll Edit permission.</EmptyState>;
  }
  return (
    <>
      <PageHeader
        title={`Upload a ${TABLE_LABELS[kind]} table`}
        sub="Fill the template from the circular, choose the file, and check the preview. It's saved as a new version from its start date; earlier cutoffs keep the version they used."
      />
      <UploadForm action={saveTableVersion.bind(null, kind, null)} withholding={taxKindOf(kind) !== null} today={todayInManila()} />
    </>
  );
}
