"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Archive, Close, DirectionsCar, Download, Search, Undo } from "@material-symbols-svg/react/w300";
import { ChoiceSelect } from "@/components/choice-select";
import { useConfirm } from "@/components/confirm-dialog";
import { DateRangePicker } from "@/components/date-range-picker";
import { EmptyState, PageHeader } from "@/components/page-header";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { btnOutline, btnRowDanger, card, rowIcon } from "@/components/ui";
import { formatClock, formatDateWithWeekday, formatWeekday } from "@/lib/dates";
import { agendaDays, dayHeading, inListFilters, type ListFilters } from "@/lib/itinerary";
import { setItineraryArchived } from "./actions";

// ITIN-6: Archive, or Restore on an archived itinerary. A refusal shows in the dialog.
export function ArchiveItineraryButton({ id, label, archived }: { id: string; label: string; archived: boolean }) {
  const [dialog, confirm] = useConfirm();
  const run = () => confirm(archived ? {
    title: `Restore the itinerary of ${label}?`,
    body: "It comes back to the Itinerary list.",
    confirmLabel: "Restore itinerary",
    pendingLabel: "Restoring…",
    run: async () => (await setItineraryArchived(id, false)).error,
  } : {
    title: `Archive the itinerary of ${label}?`,
    body: "It leaves the Itinerary list and moves to Archived. You can restore it there.",
    confirmLabel: "Archive itinerary",
    risky: true,
    pendingLabel: "Archiving…",
    run: async () => (await setItineraryArchived(id, true)).error,
  });
  return (
    <>
      <button type="button" onClick={run} className={archived ? btnOutline : btnRowDanger}>
        {archived ? <Undo width={16} height={16} aria-hidden="true" /> : <Archive width={16} height={16} aria-hidden="true" />}
        {archived ? "Restore" : "Archive"}
      </button>
      {dialog}
    </>
  );
}


export type ListItem = {
  id: string;
  date: string;
  departure: string | null;
  people: string[];
  employeeIds: string[];
  vehicle: string | null;
  stops: number;
  archived: boolean;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = 50;

// ITIN-5. The Itinerary list as a day agenda, with Upcoming or Past and its filters: a date range, an employee,
// a search and Archived (beside New itinerary). All but the search start from the address and are written back to it
// (?past=1, ?from=, ?to=, ?employee=, ?archived=1).
export function ItineraryList({ items, today, canExport, actions }: { items: ListItem[]; today: string; canExport: boolean; actions: React.ReactNode }) {
  const params = useSearchParams();
  const [filters, setFilters] = useState<ListFilters>(() => ({
    from: ISO.test(params.get("from") ?? "") ? params.get("from")! : "",
    to: ISO.test(params.get("to") ?? "") ? params.get("to")! : "",
    employee: params.get("employee") ?? "",
    archived: params.get("archived") === "1",
    past: params.get("past") === "1",
  }));
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const put = (k: string, v: string) => (v ? p.set(k, v) : p.delete(k));
    put("from", filters.from);
    put("to", filters.to);
    put("employee", filters.employee);
    put("archived", filters.archived ? "1" : "");
    put("past", filters.past ? "1" : "");
    const next = p.toString();
    if (next !== location.search.slice(1)) history.replaceState(null, "", next ? `?${next}` : location.pathname);
  }, [filters]);

  const people = useMemo(() => {
    const names = new Map<string, string>();
    for (const item of items) item.employeeIds.forEach((id, i) => names.set(id, item.people[i]));
    return [{ value: "", label: "All employees" }, ...[...names].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))];
  }, [items]);

  const ranged = Boolean(filters.from || filters.to);
  const q = query.trim().toLowerCase();
  const shown = items.filter((item) => inListFilters(item, filters, today)
    && (!q || `${item.people.join(" ")} ${item.vehicle ?? ""}`.toLowerCase().includes(q)));
  const days = agendaDays(shown, filters.past && !ranged, limit);
  const set = (change: Partial<ListFilters>) => { setFilters({ ...filters, ...change }); setLimit(PAGE); };
  const narrowed = Boolean(ranged || filters.employee || q);
  const none = filters.archived ? "No archived itineraries" : ranged ? "No itineraries on these dates" : filters.past ? "No past itineraries" : "Nothing planned from today on";

  return (
    <>
      <PageHeader title="Itinerary" actions={
        <>
          <button type="button" aria-pressed={filters.archived} onClick={() => set({ archived: !filters.archived })}
            className={`${btnOutline} ${filters.archived ? "border-link bg-copy-2 text-link hover:bg-copy-3" : ""}`}>
            <Archive width={16} height={16} aria-hidden="true" />
            Archived
          </button>
          {actions}
        </>
      } />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {ranged ? null : (
          <div role="group" aria-label="Show" className="relative isolate mr-1 flex gap-1">
            {([[false, "Upcoming"], [true, "Past"]] as const).map(([past, label]) => (
              <button key={label} type="button" onClick={() => set({ past })} aria-pressed={filters.past === past}
                className={`inline-flex h-8 items-center rounded-md px-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${filters.past === past ? "font-medium text-on-navy" : "text-slate hover:bg-copy-2 hover:text-ink"}`}>
                {label}
              </button>
            ))}
            <SlidingHighlight className="rounded-md bg-navy-800" />
          </div>
        )}
        <div className="w-52">
          <ChoiceSelect id="employee-filter" label="Employee" value={people.some((p) => p.value === filters.employee) ? filters.employee : ""}
            choices={people} compact search onChange={(employee) => set({ employee })} />
        </div>
        {/* Outlined like the employee field beside them, so the toolbar reads as one row of fields. */}
        <div className="ml-auto flex flex-wrap items-center gap-2 max-sm:ml-0">
          <DateRangePicker outline value={{ start: filters.from, end: filters.to }} today={today} onChange={(r) => set({ from: r.start, to: r.end })} />
          <label className="relative max-sm:basis-full">
            <span className="sr-only">Search people, vehicle</span>
            <Search width={15} height={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate" />
            <input type="search" autoComplete="off" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }}
              placeholder="Search people, vehicle…"
              className="h-8 w-60 rounded-md border border-line bg-surface pr-8 pl-8 text-sm text-ink placeholder:text-placeholder hover:bg-copy-2 focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link max-sm:w-full [&::-webkit-search-cancel-button]:hidden" />
            {query ? (
              <button type="button" aria-label="Clear the search"
                onClick={(e) => { setQuery(""); setLimit(PAGE); (e.currentTarget.previousElementSibling as HTMLInputElement).focus(); }}
                className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center rounded text-slate hover:bg-copy-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-link">
                <Close width={14} height={14} aria-hidden="true" />
              </button>
            ) : null}
          </label>
        </div>
      </div>
      {days.length ? (
        <div className="grid max-w-4xl gap-8">
          {filters.archived ? <h2 className="font-display text-xl font-extrabold text-heading">Archived itineraries</h2> : null}
          {days.map(([date, group]) => (
            <section key={date} aria-label={formatDateWithWeekday(date)} className="grid gap-3 sm:grid-cols-[7rem_1fr] sm:gap-6">
              <div className="sm:sticky sm:top-4 sm:self-start">
                <h3 className={`font-display text-lg font-extrabold ${date === today ? "text-link" : "text-heading"}`}>{dayHeading(date, today)}</h3>
                <p className="text-sm text-slate">{formatWeekday(date)}{date.slice(0, 4) === today.slice(0, 4) ? "" : `, ${date.slice(0, 4)}`}</p>
              </div>
              <ol className="grid gap-3 border-l-2 border-hairline pl-6">
                {group.map((i) => <AgendaCard key={i.id} item={i} today={date === today} canExport={canExport} />)}
              </ol>
            </section>
          ))}
          {shown.length > limit ? (
            <button type="button" onClick={() => setLimit(limit + PAGE)} className={`${btnOutline} justify-self-start sm:ml-38`}>
              Show {Math.min(PAGE, shown.length - limit)} more of {shown.length - limit}
            </button>
          ) : null}
        </div>
      ) : (
        <EmptyState title={none}>
          {narrowed ? "Change the dates, the employee or the search."
            : filters.archived ? "Itineraries you archive show here. You can restore them."
              : filters.past ? "Itineraries show here once their date has passed."
                : "Make one with New itinerary, or choose Past for earlier ones."}
        </EmptyState>
      )}
    </>
  );
}

// ITIN-5. One itinerary on the day agenda: Departure time, the people with their initials, the vehicle and a dot per stop.
// With Itinerary Export, the A4 PDF (ITIN-10) downloads from a button beside the link.
function AgendaCard({ item: i, today, canExport }: { item: ListItem; today: boolean; canExport: boolean }) {
  return (
    <li className="relative">
      <span aria-hidden="true" className={`absolute top-5 -left-[1.95rem] size-3 rounded-full ring-4 ring-mist ${today ? "bg-link" : "bg-line-strong"}`} />
      <div className={`${card} flex items-center hover:border-line-strong hover:bg-surface`}>
        <Link href={`/itinerary/${i.id}`} className="grid min-w-0 flex-1 grid-cols-[5.5rem_1fr_auto] items-center gap-4 rounded-[inherit] p-4 focus-visible:outline-2 focus-visible:outline-link">
          <span className="font-display text-lg font-extrabold text-heading tabular-nums">
            {i.departure ? formatClock(i.departure) : <span className="font-sans text-sm font-medium text-slate">No time</span>}
          </span>
          <span className="grid min-w-0 gap-1.5">
            <span className="flex min-w-0 items-center gap-2">
              <span aria-hidden="true" className="flex -space-x-2 max-sm:hidden">
                {i.people.slice(0, 3).map((name, n) => <Initials key={i.employeeIds[n]} name={name} />)}
              </span>
              <span className="min-w-0 truncate text-sm font-medium text-ink">{i.people.join(", ")}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm text-slate">
              <DirectionsCar width={16} height={16} aria-hidden="true" />{i.vehicle ?? "No vehicle"}
            </span>
          </span>
          <span className="grid justify-items-end gap-1">
            <span aria-hidden="true" className="flex gap-1 max-sm:hidden">
              {Array.from({ length: i.stops }, (_, k) => <span key={k} className="size-2 rounded-full bg-link" />)}
            </span>
            <span className="text-xs text-slate">{i.stops} {i.stops === 1 ? "stop" : "stops"}</span>
          </span>
        </Link>
        {canExport ? (
          <a href={`/itinerary/${i.id}/pdf?paper=a4`} download title="Download A4"
            aria-label={`Download the itinerary of ${i.people.join(", ")}, ${formatDateWithWeekday(i.date)}, as an A4 PDF`} className={`${rowIcon} mr-3 shrink-0`}>
            <Download width={16} height={16} aria-hidden="true" />
          </a>
        ) : null}
      </div>
    </li>
  );
}

const HUES = ["indigo", "terracotta", "teal", "saffron", "plum", "coral", "steel", "nutmeg"];

// A person's initials on a chart hue picked from their name, so the same person keeps the same colour.
function Initials({ name }: { name: string }) {
  const hue = HUES[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % HUES.length];
  const parts = name.trim().split(/\s+/);
  return (
    <span style={{ background: `var(--chart-${hue})` }}
      className="grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold text-white ring-2 ring-surface">
      {parts[0]?.[0]}{parts.length > 1 ? parts.at(-1)?.[0] : ""}
    </span>
  );
}
