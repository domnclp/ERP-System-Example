import { Suspense } from "react";
import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { addDays, pickCurrentCutoff } from "@/lib/cutoffs";
import { todayInManila } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { CreateCutoffButton, PayrollMenu } from "./controls";
import { loadHolidays, loadRestDays } from "./data";
import { CutoffView } from "./cutoffs/[id]/cutoff-view";
import { DueWarning } from "./reports/due-warning";

export const metadata: Metadata = {
  title: "Payroll · Example ERP",
};

export default function PayrollPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Payroll" sub="Loading the current cutoff…" />
          <div className={`${card} h-64`} />
        </>
      }
    >
      <CurrentPayroll />
    </Suspense>
  );
}

// Payroll opens on the current cutoff (pickCurrentCutoff).
async function CurrentPayroll() {
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "view")) {
    return (
      <>
        <PageHeader title="Payroll" />
        <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>
      </>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("cutoffs")
    .select("id, period_start, period_end")
    .is("archived_at", null)
    .order("period_start");
  const today = todayInManila();
  const pick = pickCurrentCutoff(data ?? [], today);

  if (!pick) {
    const canCreate = me.can("payroll", "create");
    const [restDays, holidays] = canCreate
      ? await Promise.all([loadRestDays(), loadHolidays(addDays(today, -366), addDays(today, 400))])
      : [null, []];
    return (
      <>
        <PageHeader
          title="Payroll"
          actions={
            <>
              <PayrollMenu />
              {canCreate ? <CreateCutoffButton suggestedStart={null} others={[]} restDays={restDays ?? [0]} holidays={holidays} today={today} /> : null}
            </>
          }
        />
        <EmptyState title="No cutoffs yet">
          A cutoff has a pay period and a pay day.
          {canCreate ? " Create the first one to start." : ""}
        </EmptyState>
      </>
    );
  }

  return (
    <CutoffView
      id={pick.id}
      notice={
        <Suspense fallback={null}>
          <DueWarning />
        </Suspense>
      }
    />
  );
}
