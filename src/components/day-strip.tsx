import { TriangleFlag } from "iconoir-react";
import type { DayTile } from "@/lib/cutoffs";
import { toDate } from "@/lib/cutoffs";

const WEEKDAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];

// The day strip on the Dashboard (DES-10): one tile per day, its kind, and a
// thin bar for how much attendance is entered. Hovering a tile names the day.
export function DayStrip({ tiles, headcount, note }: { tiles: DayTile[]; headcount: number; note?: React.ReactNode }) {
  const count = (kind: DayTile["kind"]) => tiles.filter((t) => t.kind === kind).length;
  const plural = (n: number, one: string) => (n === 0 ? `no ${one}s` : `${n} ${one}${n === 1 ? "" : "s"}`);
  const ahead = tiles.filter((t) => t.ahead).length;
  // Schedule-only tiles (no Payroll view) carry no counts, so no bar to explain.
  const counted = tiles.some((t) => t.entered !== null);
  const summary = [
    plural(count("work"), "working day"),
    plural(count("rest"), "rest day"),
    plural(count("holiday"), "holiday"),
    ...(ahead ? [`${ahead} filled ahead`] : []),
  ].join(" · ");
  return (
    <section aria-label="Days in this cutoff" className="mb-7">
      <ol className="grid grid-cols-8 gap-1 sm:grid-cols-16">
        {tiles.map((t) => {
          // Today is an outline, not a fill: the page's one solid navy is its primary button.
          const tone = t.today
            ? `${t.done ? "bg-done-day" : "bg-surface"} text-ink ring-2 ring-entered ring-inset`
            : t.kind === "holiday"
              ? "bg-holiday-bg text-holiday-ink"
              : t.kind === "rest"
                ? "text-slate outline-1 -outline-offset-1 outline-line-strong outline-dashed"
                : t.done
                  ? "bg-done-day text-ink"
                  : "bg-surface text-ink ring-1 ring-hairline ring-inset";
          return (
            <li
              key={t.date}
              title={t.label}
              className={`relative flex flex-col items-center gap-px overflow-hidden rounded-lg pt-2 pb-2.5 tabular-nums ${tone}`}
            >
              <span className="sr-only">{t.today ? `${t.label}, today` : t.label}</span>
              <span aria-hidden="true" className={`text-xs ${t.today ? "font-semibold" : t.kind === "holiday" ? "" : "text-slate"}`}>
                {t.today ? "Today" : WEEKDAY_LETTER[toDate(t.date).getUTCDay()]}
              </span>
              <b aria-hidden="true" className="text-base font-semibold">{toDate(t.date).getUTCDate()}</b>
              {t.kind === "holiday" ? <TriangleFlag width={10} height={10} aria-hidden="true" className="absolute bottom-0.75 left-1/2 -translate-x-1/2" /> : null}
              {t.entered !== null && headcount ? (
                <span aria-hidden="true" className="absolute right-1.5 bottom-1 left-1.5 h-0.75 overflow-hidden rounded-full bg-entered-track">
                  {/* Filled ahead is fainter: entered, but the day hasn't happened yet. */}
                  <span className={`block h-full ${t.ahead ? "bg-entered/35" : "bg-entered"}`} style={{ width: `${Math.min(100, (t.entered / headcount) * 100)}%` }} />
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="mt-2.5 flex flex-wrap gap-x-4.5 gap-y-1.5 text-xs text-slate">
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded-sm bg-surface ring-1 ring-hairline ring-inset" />Working day</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded-sm ring-2 ring-entered ring-inset" />Today</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded-sm outline-1 -outline-offset-1 outline-line-strong outline-dashed" />Rest day</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded-sm bg-holiday-bg" />Holiday</span>
        {counted ? <span className="inline-flex items-center gap-1.5"><i className="h-0.75 w-3 rounded-full bg-entered" />Attendance entered</span> : null}
        {ahead ? <span className="inline-flex items-center gap-1.5"><i className="h-0.75 w-3 rounded-full bg-entered/35" />Filled ahead</span> : null}
        {note}
        <span className="sm:ml-auto">{summary}</span>
      </p>
    </section>
  );
}
