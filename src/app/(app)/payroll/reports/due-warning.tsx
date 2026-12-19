import Link from "next/link";
import { ChevronRight, Error as ErrorIcon } from "@material-symbols-svg/react/w300";
import { nameLink } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatDayMonth, formatMonthYear, todayInManila } from "@/lib/dates";
import { REMITTANCE_AGENCIES } from "@/lib/due-dates";
import { loadUrgentMonth } from "./report-data";

const NAME = Object.fromEntries(REMITTANCE_AGENCIES.map((a) => [a.key, a.key === "bir" ? "BIR 1601-C" : a.label]));

// One line at the top of Payroll (PAY-21): the most urgent
// month with a remittance or filing due within 7 days or late. It goes away
// once that month is recorded. Needs Payroll View. It sits in the cutoff
// switcher row; under 1024px it takes its own line, like the look callout.
export async function DueWarning() {
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "view")) return null;
  const urgent = await loadUrgentMonth(todayInManila());
  if (!urgent) return null;
  const list = new Intl.ListFormat("en").format(REMITTANCE_AGENCIES.filter((a) => urgent.agencies.includes(a.key)).map((a) => NAME[a.key]!));
  const many = urgent.agencies.length > 1;
  return (
    <p
      role="status"
      className={`flex flex-wrap max-lg:order-last max-lg:basis-full items-center gap-x-2 gap-y-1 rounded-md border px-4 py-2.5 text-sm ${urgent.late ? "border-danger bg-danger-bg text-danger" : "border-notice-line bg-notice-bg text-notice-ink"}`}
    >
      <ErrorIcon width={16} height={16} aria-hidden="true" className="shrink-0" />
      <span>
        {formatMonthYear(urgent.month)}: {list} {urgent.late ? `${many ? "are" : "is"} late. ${many ? "The first was" : "It was"} due` : `${many ? "are" : "is"} due`}{" "}
        {formatDayMonth(urgent.due)}.
      </span>
      <Link href={`/payroll/reports?month=${urgent.month.slice(0, 7)}`} className={`inline-flex items-center gap-1 ${nameLink}`}>
        Reports & Exports
        <ChevronRight width={14} height={14} aria-hidden="true" />
      </Link>
    </p>
  );
}
