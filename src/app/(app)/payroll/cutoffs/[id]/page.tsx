import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { isId } from "@/lib/forms";
import { CutoffView } from "./cutoff-view";

export const metadata: Metadata = {
  title: "Payroll · Acme Enterprises",
};

export default function CutoffPage({ params }: PageProps<"/payroll/cutoffs/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Payroll" sub="Loading…" />
          <div className={`${card} h-48`} />
        </>
      }
    >
      <Cutoff params={params} />
    </Suspense>
  );
}

async function Cutoff({ params }: Pick<PageProps<"/payroll/cutoffs/[id]">, "params">) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <CutoffView id={id} />;
}
