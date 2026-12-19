import Link from "next/link";
import { notFound } from "next/navigation";
import { Face, UploadFile } from "@material-symbols-svg/react/w300";
import { EmptyState, PageHeader } from "@/components/page-header";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { cutoffOptions } from "@/lib/cutoffs";
import { formatLongPeriod, todayInManila } from "@/lib/dates";
import { usesLocalSupabase } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { CutoffSwitcher } from "@/app/(app)/payroll/controls";
import { loadCutoffAttendance, loadHolidays, loadRestDays } from "@/app/(app)/payroll/data";
import { FillPresentButton, PrintTimeRecordButton } from "./attendance-controls";
import { AttendanceSection } from "./attendance-section";
import { countUnusedPunches } from "./unused-punches/data";

// One cutoff's attendance. Attendance opens on the current cutoff; the
// switcher moves to others. It uses the Attendance permissions (ATT-4, ACC-5).
export async function AttendanceView({ id }: { id: string }) {
  const supabase = await createClient();
  // RLS hides the cutoffs from anyone without Attendance or Payroll View, so these can start
  // before the permission check.
  const [me, { data: c }, restDays, { data: all }] = await Promise.all([
    getCurrentAdmin(),
    supabase.from("cutoffs").select("id, period_start, period_end, pay_day, status, archived_at").eq("id", id).maybeSingle(),
    loadRestDays(),
    supabase.from("cutoffs").select("id, period_start, period_end").is("archived_at", null).order("period_start"),
  ]);
  if (!me.can("attendance", "view")) {
    return <EmptyState title="You don't have access to Attendance">Ask the Super Admin if you need it.</EmptyState>;
  }
  if (!c || c.archived_at) notFound();
  // Start the section's attendance read now; it's cached, so the section reuses it.
  void loadCutoffAttendance({ id: c.id, start: c.period_start, end: c.period_end, status: c.status });
  const today = todayInManila();
  const options = cutoffOptions(all ?? [], today);
  const [holidays, unused] = await Promise.all([
    loadHolidays(c.period_start, c.period_end),
    countUnusedPunches(c.period_start, c.period_end),
  ]);
  const canEnter = c.status === "open" && me.can("attendance", "create");

  return (
    <>
      <PageHeader
        title={`Attendance for ${formatLongPeriod(c.period_start, c.period_end)}`}
        actions={
          <>
            <Link href={`/attendance/cutoffs/${c.id}/unused-punches`} className={btnSecondary}>
              <Face width={16} height={16} aria-hidden="true" />
              Unused punches ({unused})
            </Link>
            <PrintTimeRecordButton href={`/attendance/cutoffs/${c.id}/time-records`} label="Print time records" final={c.status === "approved" || c.status === "locked"} />
            {canEnter ? (
              <>
                <Link href={`/attendance/cutoffs/${c.id}/import`} className={btnPrimary}>
                  <UploadFile width={16} height={16} aria-hidden="true" />
                  Import CSV
                </Link>
                {/* Test data only: never on the website (Super Admin, 2026-11-21). */}
                {usesLocalSupabase() ? <FillPresentButton cutoffId={c.id} /> : null}
              </>
            ) : null}
          </>
        }
      />
      <AttendanceSection
        cutoff={c}
        restDays={restDays ?? [0]}
        holidays={holidays}
        // Keyed: FlaggedTable renders it beside the callout, so React lists it with a sibling.
        switcher={<CutoffSwitcher key="switcher" current={c.id} options={options} base="/attendance" />}
      />
    </>
  );
}
