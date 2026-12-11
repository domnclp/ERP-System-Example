import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { pickCurrentCutoff } from "@/lib/cutoffs";
import { todayInManila } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { AttendanceView } from "./cutoffs/[id]/attendance-view";

export const metadata: Metadata = {
  title: "Attendance · Acme Enterprises",
};

export default function AttendancePage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Attendance" sub="Loading the current cutoff…" />
          <div className={`${card} h-64`} />
        </>
      }
    >
      <CurrentAttendance />
    </Suspense>
  );
}

// Attendance opens on the current cutoff (pickCurrentCutoff).
async function CurrentAttendance() {
  const me = await getCurrentAdmin();
  if (!me.can("attendance", "view")) {
    return (
      <>
        <PageHeader title="Attendance" />
        <EmptyState title="You don't have access to Attendance">Ask the Super Admin if you need it.</EmptyState>
      </>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase.from("cutoffs").select("id, period_start, period_end").is("archived_at", null).order("period_start");
  const pick = pickCurrentCutoff(data ?? [], todayInManila());

  if (!pick) {
    return (
      <>
        <PageHeader title="Attendance" />
        <EmptyState title="No cutoffs yet">
          Attendance is entered per cutoff.{" "}
          <Link href="/payroll" className="font-medium text-link hover:underline">Create one on Payroll</Link>.
        </EmptyState>
      </>
    );
  }

  return <AttendanceView id={pick.id} />;
}
