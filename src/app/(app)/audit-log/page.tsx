import { Fragment, Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { dayHeading, describeAudit } from "@/lib/audit";
import { getCurrentAdmin } from "@/lib/auth";
import { addDays } from "@/lib/cutoffs";
import { todayInManila } from "@/lib/dates";
import { LogDates } from "./controls";
import { loadAuditLog } from "./data";

export const metadata: Metadata = {
  title: "Audit log · Example ERP",
};

const SUB = "Who changed what and when. Nobody can edit or delete an entry.";

const SOURCE: Record<string, string> = { server: "Server key", database: "Database" };

// Records with a page of their own: the name in the sentence links to it.
const PAGES: Record<string, string> = { employees: "/employees", cutoffs: "/payroll/cutoffs" };

// One sentence per change on one line, with a folding table per day (REC-4);
// a row opens to show every value, one field a line.
const COLUMNS: Column[] = [
  { key: "at", label: "Time", kind: "time" },
  { key: "admin", label: "Admin", muted: "noAdmin", filter: true, filterAll: "All admins" },
  { key: "record", label: "Record", filter: true, filterOnly: true, filterAll: "All records" },
  { key: "change", label: "Change", fill: true, rich: true },
  { key: "full", label: "Every value", wrap: true, filterOnly: true },
];

// Values before the arrow are slate, values after it ink; a deleted row's values are before only.
function Sentence({ change: c, href }: { change: ReturnType<typeof describeAudit>; href: string | null }) {
  return (
    <>
      {c.lead}
      {c.subject ? " " : null}
      {c.subject && href ? (
        <Link href={href} className="font-medium text-link hover:text-link-hover hover:underline">{c.subject}</Link>
      ) : c.subject}
      {c.pairs.length ? ": " : null}
      {c.pairs.map((p, i) => (
        <Fragment key={i}>
          {i ? ", " : null}
          {p.field}{" "}
          {p.before !== undefined ? <span className="text-slate">{p.before}{p.after !== undefined ? " →" : ""}</span> : null}
          {p.before !== undefined && p.after !== undefined ? " " : null}
          {p.after !== undefined ? <span className="font-semibold">{p.after}</span> : null}
        </Fragment>
      ))}
    </>
  );
}

export default function AuditLogPage({ searchParams }: PageProps<"/audit-log">) {
  return (
    <>
      <BackLink href="/users">Admins</BackLink>
      <Suspense
        fallback={
          <>
            <PageHeader title="Audit log" sub="Loading the log…" />
            <div className={`${card} h-96`} />
          </>
        }
      >
        <AuditLog searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function AuditLog({ searchParams }: Pick<PageProps<"/audit-log">, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock read below is allowed.
  const [me, query] = await Promise.all([getCurrentAdmin(), searchParams]);
  if (!me.can("audit", "view")) {
    return (
      <>
        <PageHeader title="Audit log" />
        <EmptyState title="You need Audit View to read the audit log">Ask the Super Admin what changed.</EmptyState>
      </>
    );
  }

  const today = todayInManila();
  // addDays rolls an impossible date (February 31) over, so only a real one reads back unchanged.
  const iso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && addDays(v, 0) === v ? v : "");
  const [from, to] = [iso(query.from), iso(query.to)];
  // The last 30 days unless dates are picked.
  const range = from && to && from <= to ? { start: from, end: to } : { start: addDays(today, -29), end: today };

  const entries = await loadAuditLog(range);
  const sentences: Record<string, ReactNode> = {};
  const rows: Row[] = entries.map((e) => {
    const change = describeAudit(e);
    const page = e.action !== "delete" && e.record_id ? PAGES[e.table_name] : undefined;
    sentences[e.id] = <Sentence change={change} href={page ? `${page}/${e.record_id}` : null} />;
    return {
      id: e.id,
      at: e.happened_at,
      day: dayHeading(todayInManila(new Date(e.happened_at)), today),
      admin: e.actor_name ?? `No signed-in admin · ${SOURCE[e.source] ?? e.source}`,
      noAdmin: !e.actor_name,
      record: change.record,
      change: change.text,
      full: change.full,
    };
  });

  return (
    <>
      <PageHeader title="Audit log" sub={SUB} actions={<LogDates range={range} today={today} />} />
      {rows.length ? (
        <DataTable
          columns={COLUMNS}
          rows={rows}
          rowKey="id"
          searchKeys={["change"]}
          searchLabel="Search a name or value"
          noun={["change", "changes"]}
          caption="Audit log"
          pageSize={50}
          group="day"
          rich={sentences}
          details={["full"]}
        />
      ) : (
        <EmptyState title="No changes on these dates">Pick other dates.</EmptyState>
      )}
    </>
  );
}
