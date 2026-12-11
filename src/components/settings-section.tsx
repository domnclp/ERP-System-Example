import { card } from "@/components/ui";

// Settings pages (documentation/design/settings.md, Settings pages).

/** A group of settings sections in a card under a header line (Payroll settings).
 *  The sections inside get the card's side padding. */
export function SettingsCard({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={`${card} [&_section]:px-6 [&_section]:py-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

// One block of a settings page: the title and a short line on the left, the
// fields on the right; stacked on phones. A hairline above each one separates them.
/** `level` 3 nests the section under a page heading that groups several (Payroll settings). */
export function SettingsSection({ title, sub, level = 2, children }: { title: string; sub?: string; level?: 2 | 3; children: React.ReactNode }) {
  const Heading = level === 3 ? "h3" : "h2";
  const id = `settings-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={`grid gap-x-10 gap-y-3 border-t border-hairline py-6 ${level === 3 ? "md:grid-cols-[min(15rem,28%)_minmax(0,1fr)]" : "md:grid-cols-[15rem_minmax(0,1fr)]"}`}>
      <div>
        <Heading id={id} className="text-base font-semibold text-ink">{title}</Heading>
        {sub ? <p className="mt-0.5 text-sm text-slate">{sub}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
