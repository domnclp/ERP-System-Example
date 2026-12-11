import { Suspense } from "react";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import type { Holiday } from "@/lib/cutoffs";
import { todayInManila } from "@/lib/dates";
import { loadHolidays, loadMinimumWages, loadRestDays } from "../data";
import { YearSwitcher, reportYear } from "../reports/year-switcher";
import { AddHoliday } from "./controls";
import { HolidayYear } from "./holiday-year";

export const metadata: Metadata = {
  title: "Holidays · Acme Enterprises",
};

export default function HolidaysPage({ searchParams }: PageProps<"/payroll/holidays">) {
  return (
    // Full width: the calendar and the pay rail use the whole screen.
    <div>
      <BackLink href="/payroll">Payroll</BackLink>
      <Suspense
        fallback={
          <>
            <PageHeader title="Holidays" sub="Loading…" />
            <div className={`${card} h-64`} />
          </>
        }
      >
        <Holidays searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

async function Holidays({ searchParams }: Pick<PageProps<"/payroll/holidays">, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock reads below are allowed.
  const me = await getCurrentAdmin();
  const year = reportYear(await searchParams);
  const today = todayInManila();
  const thisYear = Number(today.slice(0, 4));

  if (!me.can("payroll", "view")) {
    return (
      <>
        <PageHeader title="Holidays" />
        <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>
      </>
    );
  }

  const [holidays, restDays, wages] = await Promise.all([loadHolidays(`${year}-01-01`, `${year}-12-31`), loadRestDays(), loadMinimumWages()]);
  const rest = restDays ?? [0];
  // The calculator starts at today's minimum wage.
  const minimumWage = wages.filter((w) => w.effectiveDate <= today).at(-1)?.dailyRate;
  const count = (kind: Holiday["kind"], one: string, many: string) => {
    const n = holidays.filter((h) => h.kind === kind).length;
    return `${n} ${n === 1 ? one : many}`;
  };
  const canEdit = me.can("payroll", "edit");

  return (
    <>
      <PageHeader
        title={`Holidays for ${year}`}
        sub={
          holidays.length
            ? `${count("regular", "regular holiday", "regular holidays")}, ${count("special_non_working", "special non-working day", "special non-working days")} and ${count("special_working", "special working day", "special working days")}. Add new ones as they're proclaimed.`
            : "No holidays added yet."
        }
        actions={
          <>
            <YearSwitcher path="/payroll/holidays" year={year} />
            {canEdit ? (
              <AddHoliday
                defaultDate={year === thisYear ? today : `${year}-01-01`}
                today={today}
                holidays={holidays.map((h) => ({ date: h.date, name: h.name }))}
                restDays={rest}
              />
            ) : null}
          </>
        }
      />

      <HolidayYear
        year={year}
        today={today}
        rest={rest}
        restLabel={rest.map((d) => DAY_NAMES[d]).join(", ")}
        canEdit={canEdit}
        defaultRate={minimumWage ? String(minimumWage) : "645"}
        holidays={holidays.map((h) => ({ id: h.id, date: h.date, name: h.name, kind: h.kind }))}
      />
    </>
  );
}
