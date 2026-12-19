import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { runSteps } from "@/lib/cutoffs";
import { formatStamp } from "@/lib/dates";
import { CUTOFF_STATUS_LABEL } from "@/lib/labels";
import { WorkflowSteps } from "./workflow-steps";

type Status = keyof typeof WHAT;

const WHAT = {
  open: "Add attendance and cash advances, then send it for review.",
  in_review: "Check the register, then approve. Attendance is locked in review.",
  approved: "Payslips are saved. Lock it once everyone is paid.",
  locked: "Final. To fix a mistake, add an adjustment on a later cutoff.",
} as const;
// What finishing each step means, and what a later step needs. Kept short;
// in a narrow card a line may wrap (Super Admin, 2026-11-22).
export const DONE = { open: "Sent for review", in_review: "Approved", approved: "Locked", locked: "" } as const;
const NEEDS = { open: "", in_review: "Needs Payroll Edit or Approve", approved: "Needs Payroll Approve", locked: "Needs Payroll Approve" } as const;

// The cutoff's run events, newest first, with each actor's name. The workflow
// and Workflow approval history (Payroll settings) share this read.
export const loadRunEvents = cache(async (cutoffId: string) => {
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("cutoff_events")
    .select("id, from_status, to_status, note, actor, created_at")
    .eq("cutoff_id", cutoffId)
    .order("created_at", { ascending: false })
    .limit(20);
  const actors = [...new Set((events ?? []).flatMap((e) => (e.actor ? [e.actor] : [])))];
  const { data: accounts } = actors.length
    ? await supabase.rpc("admin_names", { p_ids: actors })
    : { data: [] };
  const name = (id: string | null) => (accounts ?? []).find((a) => a.user_id === id)?.display_name ?? "An admin";
  return { events: events ?? [], name };
});

// The four steps as a line of dots (deductions-and-totals ticket 12): a filled
// dot and a solid navy line for finished steps, with who finished each and
// when; a ringed dot for the current one; hollow dots and a hairline after.
export async function ApprovalWorkflow({ cutoffId, status }: { cutoffId: string; status: Status }) {
  const { events, name } = await loadRunEvents(cutoffId);
  const steps = runSteps(status, events);
  return (
    <WorkflowSteps
      now={WHAT[status]}
      steps={steps.map((s) => ({
        key: s.step,
        label: CUTOFF_STATUS_LABEL[s.step],
        state: s.state,
        sub:
          s.state === "done"
            ? s.finishedBy
              ? formatStamp(s.finishedBy.created_at)
              : DONE[s.step]
            : s.state === "current"
              ? "Now"
              : NEEDS[s.step],
        what: WHAT[s.step],
        // Who finished it goes in the line under the steps, which has the width.
        extra: s.finishedBy
          ? `${DONE[s.step]} by ${name(s.finishedBy.actor)}, ${formatStamp(s.finishedBy.created_at)}.${s.finishedBy.note ? ` Note: “${s.finishedBy.note}”` : ""}`
          : null,
      }))}
    />
  );
}
