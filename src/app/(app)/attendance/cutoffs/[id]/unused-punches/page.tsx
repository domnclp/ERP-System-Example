import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { fullName } from "@/lib/names";
import { formatClock, formatPeriod } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { loadUnusedPunches } from "./data";

export const metadata: Metadata = {
  title: "Unused punches · Example ERP",
};

// The reason the database saved, in the table's words (ATT-11).
const REASON: Record<string, string> = {
  "Outside the punch windows.": "Outside the punch windows",
  "No employee has this terminal ID.": "Unknown User ID",
  "The day was entered by hand or imported.": "Day entered by hand or imported",
  "The time was typed by hand.": "Time typed by hand",
  "The day's cutoff is past Open.": "Cutoff past Open",
};

const COLUMNS: Column[] = [
  { key: "date", label: "Day", kind: "date" },
  { key: "time", label: "Time" },
  { key: "name", label: "Employee", link: "href" },
  { key: "terminalId", label: "User ID" },
  { key: "reason", label: "Reason", filter: true, filterAll: "All reasons" },
];

export default function UnusedPunchesPage({ params }: PageProps<"/attendance/cutoffs/[id]/unused-punches">) {
  return (
    <Suspense fallback={<div className={`${card} h-72`} />}>
      <UnusedPunches params={params} />
    </Suspense>
  );
}

async function UnusedPunches({ params }: Pick<PageProps<"/attendance/cutoffs/[id]/unused-punches">, "params">) {
  const { id } = await params;
  if (!isId(id)) notFound();

  const supabase = await createClient();
  const [me, { data: c }] = await Promise.all([
    getCurrentAdmin(),
    supabase.from("cutoffs").select("id, period_start, period_end, archived_at").eq("id", id).maybeSingle(),
  ]);
  if (!me.can("attendance", "view")) {
    return <EmptyState title="You don't have access to Attendance">Ask the Super Admin if you need it.</EmptyState>;
  }
  if (!c || c.archived_at) notFound();
  const period = formatPeriod(c.period_start, c.period_end);
  const punches = await loadUnusedPunches(c.period_start, c.period_end);

  const rows: Row[] = punches.map((p) => ({
    id: p.id,
    date: p.work_date,
    time: formatClock(p.punch_time),
    name: p.employees ? fullName(p.employees) : "No employee",
    href: p.employee_id ? `/attendance/cutoffs/${c.id}/employees/${p.employee_id}` : null,
    terminalId: p.terminal_id,
    reason: REASON[p.problem ?? ""] ?? p.problem,
  }));

  return (
    <>
      <BackLink href={`/attendance/cutoffs/${c.id}`}>Attendance · {period}</BackLink>
      <PageHeader
        title="Unused punches"
        sub={`For ${period}. Punches the terminal sent that didn't fill a day. Use them to check times typed by hand.`}
      />
      {rows.length ? (
        <DataTable
          columns={COLUMNS}
          rows={rows}
          rowKey="id"
          searchKeys={["name", "terminalId"]}
          searchLabel="Search name or User ID"
          noun={["punch", "punches"]}
          caption={`Unused punches, ${period}`}
          view="Unused punches"
        />
      ) : (
        <EmptyState title="No unused punches">Every punch from the terminal in this cutoff filled a day.</EmptyState>
      )}
    </>
  );
}
