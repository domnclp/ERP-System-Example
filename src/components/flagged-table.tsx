"use client";

import type { ComponentProps, ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Error as ErrorIcon, FilterAlt } from "@material-symbols-svg/react/w300";
import { DataTable, type Column, type Row } from "./data-table";

// "Show them" is the look filter in the address, so it survives a reload, and a
// button outside the table (the Payroll callout, Attendance's band) can set it.
export function useLookFilter() {
  const asked = useSearchParams().get("look") === "yes";
  const setAsked = (on: boolean) => {
    const p = new URLSearchParams(location.search);
    if (on) p.set("look", "yes");
    else p.delete("look");
    // null state, as the Next.js docs show: passing history.state (Next's own) skips the router sync.
    history.replaceState(null, "", p.size ? `?${p}` : location.pathname);
  };
  return [asked, setAsked] as const;
}

// The Payroll cutoff page's callout, in the cutoff row left of the run button
// (DES-7, table cards 2026-11-22): when rows need a look, Show them filters the
// register to those rows. 36px like the buttons beside it; under 1024px it
// takes its own line and may wrap. Hidden with nothing to look at, or when
// `before` is null (an Approved or Locked cutoff).
export function LookCallout({ warned, before }: { warned: number; before: string | null }) {
  const [asked, setOnly] = useLookFilter();
  if (!warned || !before) return null;
  const who = `${warned} ${warned === 1 ? "employee" : "employees"}`;
  return (
    <div
      role="status"
      className={`flex min-h-9 items-center gap-2 rounded-lg py-1 pr-1 pl-3 text-sm ring-1 ring-inset max-lg:order-last max-lg:basis-full lg:whitespace-nowrap ${
        asked ? "bg-surface text-ink ring-hairline" : "bg-notice-bg text-notice-ink ring-notice-line"
      }`}
    >
      {asked ? <FilterAlt width={18} height={18} aria-hidden="true" className="shrink-0" /> : <ErrorIcon width={18} height={18} aria-hidden="true" className="shrink-0" />}
      <p className="mr-auto">
        {asked ? (
          <>Showing the <b className="font-semibold">{who}</b> who need a look.</>
        ) : (
          <><b className="font-semibold">{who}</b> {warned === 1 ? "needs" : "need"} a look. Check them before {before}.</>
        )}
      </p>
      <button type="button" onClick={() => setOnly(!asked)} className="h-7 shrink-0 rounded-md px-2.5 font-semibold hover:bg-copy-2">
        {asked ? "Show everyone" : "Show them"}
      </button>
    </div>
  );
}

// A link down to a flagged table that turns the look filter on first, as Show
// them does (Payroll's Needs attention). It closes the menu it sits in.
export function LookLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const [, setOnly] = useLookFilter();
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        setOnly(true);
        e.currentTarget.closest("details")?.removeAttribute("open");
      }}
    >
      {children}
    </a>
  );
}

// A table on a cutoff page whose rows can need a look (DES-7). The look filter
// in the address (from LookCallout or Attendance's band) shows only the rows
// that carry `look: "yes"`.
export function FlaggedTable({
  columns,
  rows,
  warned,
  before,
  view,
  caption,
  searchKeys,
  beside,
  children,
  ...selection
}: Pick<ComponentProps<typeof DataTable>, "selected" | "onLinkClick" | "onShown"> & {
  columns: Column[];
  rows: Row[];
  warned: number;
  /** What to check them before: "sending for review", "approving". Null turns the filter off. */
  before: string | null;
  view: string;
  caption: string;
  searchKeys: string[];
  /** Shown in a row above the table (Attendance's cutoff switcher). */
  beside?: ReactNode;
  /** Shown between `beside` and the table. */
  children?: ReactNode;
}) {
  const [asked] = useLookFilter();
  // An old link can ask after the rows are fixed; then there's nothing to show.
  const only = asked && Boolean(warned && before);

  return (
    <>
      {beside ? <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">{beside}</div> : null}
      {children}
      <DataTable
        key={String(only)}
        columns={columns}
        rows={rows}
        rowKey="id"
        searchKeys={searchKeys}
        searchLabel="Search employee"
        noun={["employee", "employees"]}
        caption={caption}
        view={only ? "Needs a look" : view}
        initialFilters={only ? { look: "yes" } : undefined}
        {...selection}
      />
    </>
  );
}
