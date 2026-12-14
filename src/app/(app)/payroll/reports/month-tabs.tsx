import Link from "next/link";
import { MONTHS } from "@/lib/dates";

// The twelve month tabs in one row on a hairline, two rows of six on phones
// (design/reports.md › Remittances). `keep` carries the rest of the query.
export function MonthTabs({ path, year, month, keep = "" }: { path: string; year: number; month: number; keep?: string }) {
  return (
    <nav aria-label="Month" className="mb-8 grid grid-cols-6 gap-x-1 border-b border-hairline sm:grid-cols-12">
      {MONTHS.map((m, i) => (
        <Link
          key={m}
          href={`${path}?year=${year}&month=${i + 1}${keep}`}
          aria-current={i + 1 === month ? "page" : undefined}
          className={`-mb-px inline-flex h-10 items-center justify-center border-b-2 px-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-link ${i + 1 === month ? "border-navy-800 text-ink" : "border-transparent text-slate hover:border-copy-edge hover:text-ink"}`}
        >
          {m === "September" ? "Sept" : m.slice(0, 3)}
        </Link>
      ))}
    </nav>
  );
}
