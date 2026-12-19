import { card } from "@/components/ui";
import type { loadLeave } from "@/app/(app)/payroll/yearly-data";

type Leave = Awaited<ReturnType<typeof loadLeave>>;

// The year's leave as of this cutoff, read-only (leave-benefit ticket 03):
// leave is used on the attendance sheet and set on the employee page. On the
// December second cutoff it also says how many unused days are paid.
export function LeaveSummary({ year, leave, unusedDays }: { year: number; leave: Leave; unusedDays: number }) {
  return (
    <section aria-labelledby="leave-summary-title" className={`${card} mt-5 px-6 py-5`}>
      <h2 id="leave-summary-title" className="text-base font-bold text-ink">Leave {year}</h2>
      <dl className="mt-3 grid max-w-xl grid-cols-2 gap-x-6 gap-y-1 text-sm text-ink tabular-nums">
        {([["Service incentive leave", leave.annual], ["Sick leave", leave.sick]] as const).map(([title, k]) => (
          <div key={title} className="flex justify-between gap-3 border-b border-rule py-1.5">
            <dt>{title}</dt>
            <dd>
              {k.left} of {k.allowed} left <span className="text-slate">· {k.used} used</span>
            </dd>
          </div>
        ))}
      </dl>
      {unusedDays ? (
        <p className="mt-3 text-sm text-ink">
          {unusedDays} unused {unusedDays === 1 ? "day" : "days"} of service incentive leave {unusedDays === 1 ? "is" : "are"} paid on this cutoff.
        </p>
      ) : null}
    </section>
  );
}
