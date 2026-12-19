import { Undo } from "@material-symbols-svg/react/w300";
import { SettingsCard } from "@/components/settings-section";
import { runMove } from "@/lib/cutoffs";
import { formatStampDate, formatStampTime } from "@/lib/dates";
import { loadRunEvents } from "../cutoffs/[id]/run-panel";

// Who moved this cutoff along its run, and when: a log grouped by day, newest first.
// It sits in the space on the right from 1280px, and after the settings below that.
export async function RunHistory({ cutoffId, period }: { cutoffId: string; period: string }) {
  const { events, name } = await loadRunEvents(cutoffId);
  const days = Map.groupBy(events, (e) => formatStampDate(e.created_at));
  return (
    <aside className="min-w-0 xl:sticky xl:top-5 xl:max-h-[calc(100dvh-2.5rem)] xl:overflow-y-auto">
      <SettingsCard title="Workflow approval history" aside={<span className="text-sm text-slate tabular-nums">{period}</span>}>
        {events.length ? [...days].map(([day, moves]) => (
          <div key={day} className="border-t border-hairline px-6 pt-4 pb-1">
            <h3 className="text-xs font-semibold tracking-wider text-slate uppercase">{day}</h3>
            <ul className="mt-1">
              {moves.map((e) => {
                const { text, back } = runMove(e.from_status, e.to_status);
                return (
                  <li key={e.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 border-b border-rule py-3 text-sm last:border-b-0">
                    <span className="text-slate tabular-nums">{formatStampTime(e.created_at)}</span>
                    <div>
                      <p className={`font-semibold ${back ? "text-notice-ink" : "text-ink"}`}>
                        {back ? <Undo width={14} height={14} aria-hidden="true" className="mr-1 inline align-[-2px]" /> : null}
                        {text}
                      </p>
                      <p className="text-slate">by {name(e.actor)}</p>
                      {e.note ? <p className="mt-0.5 break-words text-ink">Reason: {e.note}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )) : <p className="border-t border-hairline px-6 py-5 text-sm text-slate">Nobody has moved this cutoff yet.</p>}
      </SettingsCard>
    </aside>
  );
}
