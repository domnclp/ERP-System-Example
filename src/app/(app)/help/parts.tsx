import { Suspense } from "react";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { td, th } from "@/components/ui";
import { getCurrentAdmin, MODULES, type Module } from "@/lib/auth";
import { helpHref, placeOf } from "@/lib/help";

// The shared parts every Help page is built from (SYS-11). Copy rules: design/help.md.

const crumbLink = "text-slate hover:text-link hover:underline";

/** A Help page: breadcrumb, title, "On this page", the page, Next steps, then Previous and Next. */
export function HelpArticle({
  chapter,
  page,
  nextSteps,
  hidePagination,
  children,
}: {
  chapter: string;
  page: string;
  nextSteps?: { href: string; label: string }[];
  hidePagination?: boolean;
  children: React.ReactNode;
}) {
  const place = placeOf(chapter, page);
  if (!place) throw new Error(`Help page ${chapter}/${page} isn't in the Help list`);
  const { chapter: c, page: p, previous, next } = place;

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/help" className={crumbLink}>Help</Link></li>
          <li aria-hidden="true" className="text-slate">›</li>
          <li><Link href={`/help#${c.slug}`} className={crumbLink}>{c.title}</Link></li>
          <li aria-hidden="true" className="text-slate">›</li>
          <li aria-current="page" className="text-ink">{p.title}</li>
        </ol>
      </nav>
      <PageHeader title={p.title} sub={p.summary} />
      <Suspense fallback={<div className="h-72" />}>
        <Gate module={c.module}>
          <div className="grid gap-y-5 xl:grid-cols-[minmax(0,1fr)_12rem] xl:gap-x-10">
            <hr className="border-line xl:col-start-1" />
            <nav aria-label="On this page" className="xl:sticky xl:top-8 xl:col-start-2 xl:row-start-2 xl:self-start">
              <p className="text-sm font-bold text-ink">On this page</p>
              <ul className="mt-2 border-l border-hairline text-sm">
                {p.sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="-ml-px block border-l border-transparent py-1.5 pl-3 text-slate hover:border-line-strong hover:text-ink">
                      {s.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <article className="help-prose min-w-0 space-y-5 text-ink xl:col-start-1 xl:row-start-2">
              {children}
              {nextSteps?.length ? (
                <section aria-labelledby="next-steps-h">
                  <h2 id="next-steps-h" className="text-lg font-bold text-ink">Next steps</h2>
                  <ul className="mt-3 space-y-1.5">
                    {nextSteps.map((n) => (
                      <li key={n.href}><Link href={n.href} className="font-medium text-link hover:text-link-hover hover:underline">{n.label}</Link></li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {!hidePagination && (previous || next) ? (
                <nav aria-label="Previous and next page" className="grid gap-3 border-t border-hairline pt-6 sm:grid-cols-2">
                  {previous ? (
                    <Link href={helpHref(previous.chapter, previous.page)} className="block py-2 text-link hover:underline">
                      <span className="block text-xs text-slate">Previous</span>{previous.page.title}
                    </Link>
                  ) : null}
                  {next ? (
                    <Link href={helpHref(next.chapter, next.page)} className="block py-2 text-link hover:underline sm:col-start-2 sm:text-right">
                      <span className="block text-xs text-slate">Next</span>{next.page.title}
                    </Link>
                  ) : null}
                </nav>
              ) : null}
            </article>
          </div>
        </Gate>
      </Suspense>
    </>
  );
}

// can() only decides what's shown; the live tables a page reads still go through RLS.
async function Gate({ module, children }: { module: Module; children: React.ReactNode }) {
  const me = await getCurrentAdmin();
  if (me.can(module, "view")) return children;
  const label = MODULES.find((m) => m.key === module)?.label ?? module;
  return <EmptyState title={`You don't have access to ${label}`}>Ask the Super Admin if you need it.</EmptyState>;
}

/** One section of a page. Its id comes from the Help list, so "On this page" and search land on it. */
export function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-8 space-y-3 [&>ul]:max-w-[68ch]">
      <h2 id={`${id}-h`} className="text-lg font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** Numbered how-to steps, as a plain numbered list. */
export function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="max-w-[68ch] list-decimal space-y-2 pl-6 marker:text-slate">{children}</ol>;
}

/** Where a how-to happens: "Payroll › Menu › Holidays". */
export function Where({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-sm text-slate">Where: <b className="text-ink">{children}</b></div>
  );
}

/** The permission a step needs, as admins see it: "Payroll Approve". */
export function Needs({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-sm text-slate">Needs {children}</span>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return (
    <p><b>Note.</b> {children}</p>
  );
}

function Listed({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="max-w-[68ch]">
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 marker:text-slate">{children}</ul>
    </div>
  );
}

/** Settled edge cases, one list item each. */
export function SpecialCases({ children }: { children: React.ReactNode }) {
  return <Listed title="Special cases">{children}</Listed>;
}

/** Rules still open in the requirements, so admins know the system is waiting, not wrong. */
export function StillDeciding({ children }: { children: React.ReactNode }) {
  return <Listed title="Still being decided">{children}</Listed>;
}

/** A worked example, at a ₱645 daily rate. */
export function Example({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="max-w-[68ch]">
      <h3 className="font-semibold">Example · {title}</h3>
      <div className="mt-3">{children}</div>
    </div>
  );
}

/** A table in the house look. The first column is each row's header. */
export function HelpTable({ caption, head, rows }: { caption: string; head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-hairline">
          <tr>{head.map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) =>
                j === 0 ? <th key={j} scope="row" className={`${td} text-left font-medium`}>{cell}</th> : <td key={j} className={td}>{cell}</td>,
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
