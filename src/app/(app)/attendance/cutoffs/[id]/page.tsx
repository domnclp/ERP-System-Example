import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { isId } from "@/lib/forms";
import { AttendanceView } from "./attendance-view";

export const metadata: Metadata = {
  title: "Attendance · Acme Enterprises",
};

export default function AttendanceCutoffPage({ params }: PageProps<"/attendance/cutoffs/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Attendance" sub="Loading…" />
          <div className={`${card} h-48`} />
        </>
      }
    >
      <Cutoff params={params} />
    </Suspense>
  );
}

async function Cutoff({ params }: Pick<PageProps<"/attendance/cutoffs/[id]">, "params">) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <AttendanceView id={id} />;
}
