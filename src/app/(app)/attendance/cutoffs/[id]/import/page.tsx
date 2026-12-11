import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { isId } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { formatPeriod } from "@/lib/dates";
import { ImportForm } from "./import-form";

export const metadata: Metadata = {
  title: "Import attendance · Acme Enterprises",
};

export default function ImportPage({ params }: PageProps<"/attendance/cutoffs/[id]/import">) {
  return (
    <div className="max-w-4xl">
      <Suspense fallback={<div className={`${card} h-72`} />}>
        <Import params={params} />
      </Suspense>
    </div>
  );
}

async function Import({ params }: Pick<PageProps<"/attendance/cutoffs/[id]/import">, "params">) {
  const { id } = await params;
  if (!isId(id)) notFound();

  const me = await getCurrentAdmin();
  const supabase = await createClient();
  const [{ data: c }, { data: field }] = await Promise.all([
    supabase.from("cutoffs").select("id, period_start, period_end, status, archived_at").eq("id", id).maybeSingle(),
    // Field staff are a few drivers and helpers, far under 1,000 rows.
    supabase.from("employees").select("employee_no, job_designations!inner(field_staff)").is("archived_at", null).eq("job_designations.field_staff", true),
  ]);
  if (!c || c.archived_at) notFound();
  const period = formatPeriod(c.period_start, c.period_end);

  return (
    <>
      <BackLink href={`/attendance/cutoffs/${c.id}`}>Attendance · {period}</BackLink>
      <PageHeader
        title="Import attendance"
        sub={`For ${period}. Upload a CSV export from a punch-card or face terminal, with one row per employee per day.`}
      />
      {c.status !== "open" ? (
        <EmptyState title="Attendance is closed">You can import only while the cutoff is Open.</EmptyState>
      ) : !me.can("attendance", "create") ? (
        <EmptyState title="You can't enter attendance">Ask the Super Admin for the Attendance Create permission.</EmptyState>
      ) : (
        <ImportForm cutoffId={c.id} period={{ start: c.period_start, end: c.period_end }} fieldStaff={(field ?? []).map((e) => e.employee_no.toUpperCase())} />
      )}
    </>
  );
}
