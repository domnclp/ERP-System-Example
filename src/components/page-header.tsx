// Title row for signed-in screens: the Playfair title with an optional slate
// line under it, and the actions on the right.
export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-balance text-heading sm:text-title">{title}</h1>
        {sub ? <div className="mt-1.5 text-sm text-slate">{sub}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-1">{actions}</div> : null}
    </div>
  );
}

// An empty or no-access block: keeps its frame, one sentence, no picture.
// `flat` sits inside a card (no box of its own), centred, with an optional icon.
export function EmptyState({ title, icon: Icon, flat, children }: { title: string; icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>; flat?: boolean; children?: React.ReactNode }) {
  return (
    <div className={flat ? "border-b border-hairline px-5 py-10 text-center" : "rounded-lg border border-hairline bg-card px-5 py-8"}>
      {Icon ? <Icon width={24} height={24} aria-hidden="true" className="mx-auto mb-2 text-slate" /> : null}
      <p className="font-medium text-ink">{title}</p>
      {children ? <p className="mt-1 text-sm text-ink">{children}</p> : null}
    </div>
  );
}
