import Link from "next/link";
import { ChevronLeft, ChevronRight } from "@material-symbols-svg/react/w300";
import { todayInManila } from "@/lib/dates";

// The year a report covers, from ?year=, defaulting to this year.
export function reportYear(query: Record<string, string | string[] | undefined>) {
  const asked = Number(typeof query.year === "string" ? query.year : NaN);
  return Number.isInteger(asked) && asked >= 2020 && asked <= 2100 ? asked : Number(todayInManila().slice(0, 4));
}

// The year shown, between links to the years either side, in one outlined
// group. `keep` carries the rest of the query, like the chosen month.
export function YearSwitcher({ path, year, keep = "" }: { path: string; year: number; keep?: string }) {
  const step = "inline-grid size-10 place-items-center text-slate hover:bg-copy-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-link";
  return (
    <div className="inline-flex h-11 items-center rounded-md border border-copy-edge bg-surface">
      <Link href={`${path}?year=${year - 1}${keep}`} className={`${step} rounded-l-md`} aria-label={`Previous year, ${year - 1}`}>
        <ChevronLeft width={16} height={16} aria-hidden="true" />
      </Link>
      <span className="px-1.5 text-sm font-medium text-ink tabular-nums">{year}</span>
      <Link href={`${path}?year=${year + 1}${keep}`} className={`${step} rounded-r-md`} aria-label={`Next year, ${year + 1}`}>
        <ChevronRight width={16} height={16} aria-hidden="true" />
      </Link>
    </div>
  );
}
